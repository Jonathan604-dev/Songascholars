import { addDays, subDays } from "date-fns";
import type {
  Announcement,
  Assessment,
  Assignment,
  AttendanceRecord,
  Certificate,
  DirectMessage,
  Enrollment,
  LearningMaterial,
  ProgramEvaluation,
  SessionFeedback,
  Submission,
  TrainingSession,
} from "@/types";

export function createSeedLearning(now: Date = new Date()): {
  enrollments: Enrollment[];
  trainingSessions: TrainingSession[];
  attendanceRecords: AttendanceRecord[];
  learningMaterials: LearningMaterial[];
  assignments: Assignment[];
  submissions: Submission[];
  certificates: Certificate[];
  announcements: Announcement[];
  assessments: Assessment[];
  sessionFeedback: SessionFeedback[];
  directMessages: DirectMessage[];
  evaluations: ProgramEvaluation[];
} {
  const cohortIds = [
    "coh_bootcamp_active",
    "coh_career_compass_active",
    "coh_tech_sisters_active",
    "coh_tech_sisters_past",
    "coh_scrunchies_team",
  ];

  // 30 Enrollments
  const enrollments: Enrollment[] = [
    {
      id: "enr_001",
      participantId: "usr_demo_participant",
      cohortId: "coh_bootcamp_active",
      status: "active",
      progressPercent: 72,
    },
    {
      id: "enr_002",
      participantId: "usr_demo_techsister",
      cohortId: "coh_tech_sisters_active",
      status: "active",
      progressPercent: 68,
    },
  ];

  for (let i = 3; i <= 30; i++) {
    const sampleUserIdx = 19 + ((i - 3) % 24);
    const cohortId = cohortIds[i % cohortIds.length];
    enrollments.push({
      id: `enr_${String(i).padStart(3, "0")}`,
      participantId: `usr_sample_${String(sampleUserIdx).padStart(3, "0")}`,
      cohortId,
      status:
        cohortId === "coh_tech_sisters_past"
          ? "completed"
          : i === 29
            ? "withdrawn"
            : "active",
      progressPercent:
        cohortId === "coh_tech_sisters_past" ? 100 : 40 + ((i * 7) % 55),
    });
  }

  // 40 Training sessions
  const trainingSessions: TrainingSession[] = [];
  for (let i = 1; i <= 40; i++) {
    const cohortId = cohortIds[(i - 1) % cohortIds.length];
    const isPast = i <= 24;
    const dateOffset = isPast ? -(25 - i) * 2 : (i - 24) * 3;
    const dateIso = (isPast ? subDays(now, Math.abs(dateOffset)) : addDays(now, dateOffset))
      .toISOString()
      .slice(0, 10);

    trainingSessions.push({
      id: `ses_${String(i).padStart(3, "0")}`,
      cohortId,
      title:
        cohortId === "coh_tech_sisters_active"
          ? `Tech Sisters Lab Session ${i}`
          : cohortId === "coh_career_compass_active"
            ? `Career Compass School Session ${i}`
            : `Leadership Workshop Session ${i}`,
      date: dateIso,
      startTime: i % 2 === 0 ? "14:00" : "09:30",
      endTime: i % 2 === 0 ? "16:30" : "12:00",
      location:
        cohortId === "coh_tech_sisters_active"
          ? "Kigali Hub / Hybrid"
          : "Kigali Learning Center",
      meetingLink:
        cohortId === "coh_tech_sisters_active"
          ? "https://meet.example.test/songa-demo"
          : undefined,
      trainerId:
        cohortId === "coh_tech_sisters_active" ? "usr_sample_044" : "usr_demo_mentor",
      status: isPast
        ? i === 12
          ? "cancelled"
          : "completed"
        : i === 30
          ? "rescheduled"
          : "scheduled",
      rescheduleReason: i === 30 ? "Moved to afternoon slot for school timetable alignment." : undefined,
    });
  }

  // 300 Attendance records
  const attendanceStatuses: AttendanceRecord["status"][] = [
    "present",
    "present",
    "present",
    "present",
    "late",
    "absent",
    "excused",
  ];
  const attendanceRecords: AttendanceRecord[] = [];
  for (let i = 1; i <= 300; i++) {
    const sessionIdx = ((i - 1) % 24) + 1;
    const enrollment = enrollments[(i - 1) % enrollments.length];
    attendanceRecords.push({
      id: `att_${String(i).padStart(3, "0")}`,
      sessionId: `ses_${String(sessionIdx).padStart(3, "0")}`,
      participantId: enrollment.participantId,
      status: attendanceStatuses[i % attendanceStatuses.length],
      note: i % 15 === 0 ? "Notified coordinator in advance." : undefined,
    });
  }

  // 25 Learning materials
  const materialTypes: LearningMaterial["type"][] = [
    "pdf",
    "video",
    "slides",
    "document",
    "link",
  ];
  const learningMaterials: LearningMaterial[] = [];
  for (let i = 1; i <= 25; i++) {
    const cohortId = cohortIds[(i - 1) % cohortIds.length];
    learningMaterials.push({
      id: `mat_${String(i).padStart(3, "0")}`,
      cohortId,
      title: `Preparation Module ${i}: ${
        cohortId.includes("tech_sisters")
          ? "Web Development Foundations"
          : "Character & Leadership Practice"
      }`,
      type: materialTypes[(i - 1) % materialTypes.length],
      category: cohortId.includes("tech_sisters")
        ? "Technical Skills"
        : "Leadership & Character",
      url: "https://example.test/songa-demo-material",
      addedBy: cohortId.includes("tech_sisters")
        ? "usr_sample_044"
        : "usr_demo_mentor",
      addedAt: subDays(now, 30 - i).toISOString(),
      completedByParticipantIds:
        i <= 14 ? ["usr_demo_participant", "usr_demo_techsister"] : [],
    });
  }

  // 12 Assignments
  const assignments: Assignment[] = [];
  for (let i = 1; i <= 12; i++) {
    const cohortId = cohortIds[(i - 1) % 3];
    const isPastDue = i <= 6;
    assignments.push({
      id: `asg_${String(i).padStart(3, "0")}`,
      cohortId,
      title: `Reflection & Practice Task ${i}`,
      description:
        "Complete the structured worksheet and upload a brief summary of your preparation milestones.",
      dueDate: (isPastDue ? subDays(now, 15 - i * 2) : addDays(now, (i - 5) * 4)).toISOString(),
      maxScore: 100,
      createdBy:
        cohortId === "coh_tech_sisters_active"
          ? "usr_sample_044"
          : "usr_demo_mentor",
    });
  }

  // 80 Submissions
  const submissionStatuses: Submission["status"][] = [
    "graded",
    "graded",
    "submitted",
    "late",
    "not_started",
  ];
  const submissions: Submission[] = [];
  for (let i = 1; i <= 80; i++) {
    const asgIdx = ((i - 1) % 12) + 1;
    const enrollment = enrollments[(i - 1) % 20];
    const status = submissionStatuses[i % submissionStatuses.length];
    submissions.push({
      id: `sub_${String(i).padStart(3, "0")}`,
      assignmentId: `asg_${String(asgIdx).padStart(3, "0")}`,
      participantId: enrollment.participantId,
      status,
      submittedAt:
        status === "not_started"
          ? undefined
          : subDays(now, (i % 10) + 1).toISOString(),
      textResponse:
        status === "not_started"
          ? undefined
          : "Completed sample reflection and action plan.",
      score: status === "graded" ? 75 + (i % 24) : undefined,
      feedback:
        status === "graded"
          ? "Thoughtful reflection demonstrating ownership and clarity."
          : undefined,
    });
  }

  // 10 Certificates
  const certificates: Certificate[] = [];
  for (let i = 1; i <= 10; i++) {
    const cohortId = i <= 4 ? "coh_tech_sisters_past" : "coh_bootcamp_active";
    const participantId =
      i === 1
        ? "usr_demo_participant"
        : i === 2
          ? "usr_demo_techsister"
          : `usr_sample_${String(20 + i).padStart(3, "0")}`;
    certificates.push({
      id: `crt_${String(i).padStart(3, "0")}`,
      participantId,
      cohortId,
      title:
        cohortId === "coh_tech_sisters_past"
          ? "Tech Sisters Foundations Certificate (Demo)"
          : "Songa Leadership Academy Participation Certificate (Demo)",
      issuedAt: i <= 5 ? subDays(now, 10 + i).toISOString() : undefined,
      status: i <= 5 ? "issued" : i <= 8 ? "approved" : "pending",
      isDemo: true,
    });
  }

  const announcements: Announcement[] = [
    {
      id: "ann_001",
      programId: "prg_leadership_academy",
      cohortId: "coh_bootcamp_active",
      title: "Welcome to this week's Leadership Preparation Workshop",
      body: "Please review Module 3 before Saturday's Kigali session and bring your personal growth reflection notes.",
      authorId: "usr_demo_coordinator",
      publishedAt: subDays(now, 2).toISOString(),
      audience: "cohort",
    },
    {
      id: "ann_002",
      programId: "prg_girls_initiative",
      cohortId: "coh_tech_sisters_active",
      title: "Tech Sisters Weekly Coding Lab Schedule",
      body: "This week we cover responsive layouts and accessible forms. Mentors will hold open Q&A after the lab.",
      authorId: "usr_sample_044",
      publishedAt: subDays(now, 3).toISOString(),
      audience: "cohort",
    },
    {
      id: "ann_003",
      title: "Safeguarding & Community Standards Reminder",
      body: "All participants and mentors uphold Songa's values of Hope, Integrity, Service, Collaboration, and Excellence.",
      authorId: "usr_demo_manager",
      publishedAt: subDays(now, 6).toISOString(),
      audience: "all_participants",
    },
  ];

  const assessments: Assessment[] = [
    {
      id: "asm_001",
      participantId: "usr_demo_participant",
      cohortId: "coh_bootcamp_active",
      evaluatorId: "usr_demo_mentor",
      date: subDays(now, 5).toISOString(),
      scores: {
        communication: 4,
        leadership: 5,
        teamwork: 4,
        technicalOrPreparation: 5,
      },
      notes: "Consistent preparation and strong support for peers in group exercises.",
    },
    {
      id: "asm_002",
      participantId: "usr_demo_techsister",
      cohortId: "coh_tech_sisters_active",
      evaluatorId: "usr_sample_044",
      date: subDays(now, 4).toISOString(),
      scores: {
        communication: 4,
        leadership: 4,
        teamwork: 5,
        technicalOrPreparation: 5,
      },
      notes: "Strong front-end structure and helpful code reviews with cohort peers.",
    },
  ];

  const sessionFeedback: SessionFeedback[] = [
    {
      id: "fbk_001",
      participantId: "usr_demo_participant",
      cohortId: "coh_bootcamp_active",
      sessionId: "ses_001",
      rating: 5,
      wentWell: "Clear group exercises and practical examples.",
      couldImprove: "More time for peer Q&A at the end.",
      anonymous: false,
      createdAt: subDays(now, 5).toISOString(),
    },
  ];

  const directMessages: DirectMessage[] = [
    {
      id: "msg_001",
      senderId: "usr_demo_mentor",
      recipientId: "usr_demo_participant",
      subject: "Preparation feedback for this week",
      body: "Great progress on your reflection worksheet, Eric. Keep preparing ahead of Saturday's session.",
      createdAt: subDays(now, 2).toISOString(),
      read: false,
    },
    {
      id: "msg_002",
      senderId: "usr_demo_coordinator",
      recipientId: "usr_demo_mentor",
      subject: "Cohort attendance check-in",
      body: "Hi Jean, please finalize attendance for Session 15 when convenient.",
      createdAt: subDays(now, 1).toISOString(),
      read: true,
    },
  ];

  const evaluations: ProgramEvaluation[] = [
    {
      id: "evl_001",
      programId: "prg_leadership_academy",
      activityId: "act_bootcamp",
      objectives: [
        "Develop personal leadership habits and self-awareness",
        "Strengthen readiness to recognize, pursue, and maximize opportunities",
      ],
      expectedOutcomes: [
        "Participants complete reflective action plans",
        "Consistent attendance and peer collaboration across the cohort",
      ],
      indicators: [
        {
          name: "Cohort attendance rate (Demo)",
          target: "85%",
          currentDemoValue: "88%",
        },
        {
          name: "Assignment completion (Demo)",
          target: "80%",
          currentDemoValue: "82%",
        },
      ],
      notes: "Sample evaluation record for Program Manager demonstration.",
      recommendations:
        "Maintain small-group mentorship pairings and continue Career Compass school follow-ups.",
      status: "draft",
      updatedAt: subDays(now, 4).toISOString(),
    },
    {
      id: "evl_002",
      programId: "prg_girls_initiative",
      activityId: "act_tech_sisters",
      objectives: [
        "Build foundational front-end and back-end web development skills",
        "Support confidence and practical readiness among young women",
      ],
      expectedOutcomes: [
        "Participants publish sample web projects",
        "Peer collaboration through guided coding labs",
      ],
      indicators: [
        {
          name: "Project milestone completion (Demo)",
          target: "80%",
          currentDemoValue: "84%",
        },
      ],
      notes: "Sample evaluation record for Tech Sisters.",
      recommendations: "Continue hybrid lab support for participants travelling from outside central Kigali.",
      status: "final",
      updatedAt: subDays(now, 10).toISOString(),
    },
  ];

  return {
    enrollments,
    trainingSessions,
    attendanceRecords,
    learningMaterials,
    assignments,
    submissions,
    certificates,
    announcements,
    assessments,
    sessionFeedback,
    directMessages,
    evaluations,
  };
}
