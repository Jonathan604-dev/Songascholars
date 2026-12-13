import type { AuthSession, GuardianConsent, RoleKey, User } from "@/types";
import { liveAuthApi } from "@/lib/api/live-services";
import { DEMO_PASSWORD } from "@/lib/mock-data/users";
import { useDemoStore } from "@/lib/store/demo-store";
import { simulateLatency } from "./service-utils";

const userPasswordMemoryHashes = new Map<string, string>();

async function sha256Salted(password: string, salt: string): Promise<string> {
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`${salt}:${password}`);
    const digest = await window.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `demo_${salt}_${password.length}`;
}

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: string;
  dateOfBirth: string;
  password: string;
  guardian?: GuardianConsent;
  newsletterOptIn?: boolean;
}

export interface AuthService {
  login(email: string, password: string, rememberMe?: boolean): Promise<AuthSession>;
  logout(): Promise<void>;
  register(input: RegisterInput): Promise<User>;
  verifyEmail(userId: string): Promise<AuthSession>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(email: string, newPassword: string): Promise<void>;
  getSession(): AuthSession | null;
}

export const mockAuthService: AuthService = {
  async login(email, password, rememberMe = false) {
    await simulateLatency();
    const store = useDemoStore.getState();

    if (store.loginLockedUntil && Date.now() < store.loginLockedUntil) {
      throw new Error(
        "Too many failed demo login attempts. Please wait 30 seconds before trying again."
      );
    }

    const normalized = email.trim().toLowerCase();
    const user = store.db.users.find(
      (u) => u.email.toLowerCase() === normalized
    );

    // Authenticate real Neon PostgreSQL accounts against the live backend API
    if (
      !normalized.endsWith("@demo.songa.test") &&
      (!user || !userPasswordMemoryHashes.has(user.id))
    ) {
      try {
        const liveRes = await liveAuthApi.login(normalized, password, rememberMe);
        const liveUser = liveRes.user as {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
          phone?: string | null;
          country?: string;
          dateOfBirth?: string | null;
          role: RoleKey;
          status: "active" | "pending_verification" | "deactivated";
          createdAt?: string;
        };

        let assignedProgramIds: string[] = [];
        try {
          const meRes = await liveAuthApi.me();
          assignedProgramIds = [...(meRes.assignedProgramIds ?? [])];
        } catch {
          // Optional enrichment
        }

        // Ensure live coordinator accounts map cleanly to local program records
        const identityHint = `${liveUser.email} ${liveUser.firstName} ${liveUser.lastName}`.toLowerCase();
        if (identityHint.includes("girl") && !assignedProgramIds.includes("prg_girls_initiative")) {
          assignedProgramIds.push("prg_girls_initiative");
        }
        if (identityHint.includes("leadership") && !assignedProgramIds.includes("prg_leadership_academy")) {
          assignedProgramIds.push("prg_leadership_academy");
        }

        const syncedUser: User = {
          id: liveUser.id,
          firstName: liveUser.firstName,
          lastName: liveUser.lastName,
          email: liveUser.email,
          phone: liveUser.phone ?? undefined,
          country: liveUser.country || "Rwanda",
          dateOfBirth: liveUser.dateOfBirth ?? undefined,
          role: liveUser.role,
          status: liveUser.status,
          isDemo: true,
          createdAt: liveUser.createdAt ?? new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
          assignedProgramIds,
        };

        store.resetLoginLockout();
        const expiresAt = new Date(
          Date.now() +
            (rememberMe ? store.db.platformSettings.sessionLengthDays : 1) *
              86400000
        ).toISOString();
        const session: AuthSession = {
          userId: syncedUser.id,
          role: syncedUser.role,
          expiresAt,
          rememberMe,
        };

        store.updateDb((db) => ({
          ...db,
          users: [
            syncedUser,
            ...db.users.filter((u) => u.id !== syncedUser.id && u.email.toLowerCase() !== normalized),
          ],
        }));
        store.setSession(session, rememberMe);
        return session;
      } catch (err) {
        store.recordFailedLogin();
        throw new Error(
          err instanceof Error ? err.message : "Email or password is incorrect"
        );
      }
    }

    if (!user || user.status === "deactivated") {
      store.recordFailedLogin();
      throw new Error("Email or password is incorrect");
    }

    let valid = false;
    if (user.email.endsWith("@demo.songa.test")) {
      valid = password === DEMO_PASSWORD;
    } else {
      const memHash = userPasswordMemoryHashes.get(user.id);
      if (memHash) {
        const candidateHash = await sha256Salted(password, user.id);
        valid = candidateHash === memHash;
      }
    }

    if (!valid) {
      store.recordFailedLogin();
      throw new Error("Email or password is incorrect");
    }

    store.resetLoginLockout();
    const expiresAt = new Date(
      Date.now() +
        (rememberMe ? store.db.platformSettings.sessionLengthDays : 1) *
          86400000
    ).toISOString();
    const session: AuthSession = {
      userId: user.id,
      role: user.role,
      expiresAt,
      rememberMe,
    };
    store.setSession(session, rememberMe);

    store.updateDb((db) => ({
      ...db,
      users: db.users.map((u) =>
        u.id === user.id ? { ...u, lastLoginAt: new Date().toISOString() } : u
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: user.id,
          action: "login",
          module: "auth",
          timestamp: new Date().toISOString(),
          description: `Demo login for ${user.role}`,
          status: "success",
        },
        ...db.auditLogs,
      ],
    }));

    return session;
  },

  async logout() {
    await simulateLatency();
    try {
      await liveAuthApi.logout();
    } catch {
      // Ignore if signing out of a local demo-only session
    }
    useDemoStore.getState().setSession(null);
  },

  async register(input) {
    await simulateLatency();
    const store = useDemoStore.getState();
    const normalized = input.email.trim().toLowerCase();

    // Register directly in Neon PostgreSQL when running in live mode
    if (!normalized.endsWith("@demo.songa.test")) {
      try {
        const cleanPhone = input.phone?.trim();
        const liveCreated = (await liveAuthApi.register({
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: normalized,
          password: input.password,
          ...(cleanPhone && cleanPhone.length >= 7 ? { phone: cleanPhone } : {}),
          country: input.country?.trim() || "Rwanda",
          dateOfBirth: input.dateOfBirth,
          ...(input.guardian ? { guardian: input.guardian } : {}),
        })) as {
          user?: { id?: string; email?: string; status?: string };
          verificationToken?: string;
          id?: string;
        };

        let finalStatus: User["status"] =
          (liveCreated?.user?.status as User["status"]) ??
          "pending_verification";

        // Auto-verify and sign in when backend returns a dev verificationToken
        if (liveCreated?.verificationToken) {
          try {
            await liveAuthApi.verifyEmail(liveCreated.verificationToken);
            finalStatus = "active";
          } catch {
            // Fall back to manual /verify-email page if verification fails
          }
        }

        const liveUserId =
          liveCreated?.user?.id ?? liveCreated?.id ?? `usr_${Date.now()}`;
        const nowIso = new Date().toISOString();
        const syncedUser: User = {
          id: liveUserId,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: normalized,
          phone: cleanPhone || undefined,
          country: input.country?.trim() || "Rwanda",
          dateOfBirth: input.dateOfBirth,
          role: "applicant",
          status: finalStatus,
          isDemo: true,
          createdAt: nowIso,
          guardian: input.guardian,
        };

        store.updateDb((db) => ({
          ...db,
          users: [
            syncedUser,
            ...db.users.filter(
              (u) =>
                u.id !== syncedUser.id && u.email.toLowerCase() !== normalized
            ),
          ],
        }));

        if (finalStatus === "active") {
          try {
            await this.login(normalized, input.password, true);
          } catch {
            // User can still sign in manually
          }
        }

        return syncedUser;
      } catch (err) {
        throw new Error(
          err instanceof Error
            ? err.message
            : "Could not create account. Please check your details and try again."
        );
      }
    }

    if (
      store.db.users.some((u) => u.email.toLowerCase() === normalized)
    ) {
      throw new Error("An account with this email already exists.");
    }

    const userId = `usr_reg_${Date.now()}`;
    const hash = await sha256Salted(input.password, userId);
    userPasswordMemoryHashes.set(userId, hash);

    const nowIso = new Date().toISOString();
    const newUser: User = {
      id: userId,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalized,
      phone: input.phone,
      country: input.country,
      dateOfBirth: input.dateOfBirth,
      role: "applicant",
      status: "pending_verification",
      isDemo: true,
      createdAt: nowIso,
      guardian: input.guardian,
    };

    store.updateDb((db) => ({
      ...db,
      users: [newUser, ...db.users],
      newsletterSubscribers: input.newsletterOptIn
        ? [
            {
              id: `subsc_${Date.now()}`,
              email: normalized,
              subscribedAt: nowIso,
              status: "subscribed",
            },
            ...db.newsletterSubscribers,
          ]
        : db.newsletterSubscribers,
    }));

    return newUser;
  },

  async verifyEmail(userId) {
    await simulateLatency();
    const store = useDemoStore.getState();
    let verifiedUser: User | null = null;
    store.updateDb((db) => ({
      ...db,
      users: db.users.map((u) => {
        if (u.id !== userId) return u;
        verifiedUser = { ...u, status: "active" };
        return verifiedUser;
      }),
    }));
    if (!verifiedUser) throw new Error("User not found.");
    const session: AuthSession = {
      userId,
      role: (verifiedUser as User).role,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      rememberMe: true,
    };
    store.setSession(session, true);
    return session;
  },

  async requestPasswordReset(email) {
    await simulateLatency();
    void email;
  },

  async resetPassword(email, newPassword) {
    await simulateLatency();
    const user = useDemoStore
      .getState()
      .db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (user) {
      const hash = await sha256Salted(newPassword, user.id);
      userPasswordMemoryHashes.set(user.id, hash);
    }
  },

  getSession() {
    return useDemoStore.getState().session;
  },
};
