"use client";

import * as React from "react";
import Image from "next/image";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrimaryButton, SecondaryButton } from "@/components/shared/ActionButtons";
import { FormField } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { brandConfig } from "@/lib/config/brand.config";
import { contentService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { formatRwf } from "@/lib/utils/formatters";
import { scrunchiesEnquirySchema } from "@/lib/validations";
import type { Product } from "@/types";

export default function ShopPage() {
  const products = useDemoStore((s) => s.db.products);
  const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(
    null
  );
  const [quantity, setQuantity] = React.useState(1);
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setError(null);

    const parsed = scrunchiesEnquirySchema.safeParse({
      name,
      phone,
      email,
      items: [{ productId: selectedProduct.id, quantity }],
      notes,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your enquiry form.");
      return;
    }

    setSubmitting(true);
    try {
      await contentService.submitContactMessage({
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        topic: "Scrunchies Order",
        subject: `Scrunchies order enquiry: ${selectedProduct.name} × ${quantity}`,
        message: `Product: ${selectedProduct.name} (${selectedProduct.colour})\nQuantity: ${quantity}\nEstimated total: ${formatRwf(
          selectedProduct.priceRwf * quantity
        )}\nNotes: ${notes || "None"}`,
      });
      toast.success(
        `Your Scrunchies order enquiry has been submitted! Our team will contact you shortly.`
      );
      setSelectedProduct(null);
      setQuantity(1);
      setName("");
      setPhone("");
      setEmail("");
      setNotes("");
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "Could not send this. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main id="main-content" className="py-12">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 sm:px-6">
        <PageHeader
          title="Girls' Scrunchies Shop"
          description="A social enterprise under Songa Girls Initiative supporting Songa Scholars Foundation's financial sustainability."
        />

        <div className="rounded-[12px] border border-[#EF863E]/50 bg-[#FDEEE3] p-4 text-sm text-[#14265B]">
          <strong>Direct Order Enquiries:</strong> Explore our handmade Girls&apos;
          Scrunchies collection below and submit an order enquiry. Proceeds
          support Songa Scholars Foundation&apos;s financial sustainability.
          Direct enquiries:{" "}
          <a
            href={`mailto:${brandConfig.email}`}
            className="font-bold underline"
          >
            {brandConfig.email}
          </a>
          .
        </div>

        {products.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-2">
              <p className="font-serif text-lg font-bold text-[#14265B]">
                New Scrunchies Collection Coming Soon
              </p>
              <p className="max-w-md text-sm text-[#64748B]">
                Our Girls&apos; Scrunchies catalogue is being updated. Reach out to{" "}
                <a
                  href={`mailto:${brandConfig.email}`}
                  className="font-semibold text-[#C26227] underline"
                >
                  {brandConfig.email}
                </a>{" "}
                for custom or bulk orders.
              </p>
            </CardContent>
          </Card>
        ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <Card key={product.id} className="flex flex-col justify-between overflow-hidden">
              <div className="relative h-48 w-full bg-[#14265B]">
                <Image
                  src={product.image || "/images/placeholder-program.svg"}
                  alt={product.name}
                  fill
                  unoptimized
                  className="object-cover"
                />
              </div>
              <CardHeader className="space-y-2 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#64748B]">
                    {product.colour}
                  </span>
                  <StatusBadge status={product.status} />
                </div>
                <CardTitle className="text-lg">{product.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-serif text-xl font-bold text-[#14265B] tabular-nums">
                  {formatRwf(product.priceRwf)}
                </p>
                <p className="text-xs text-[#64748B] tabular-nums">
                  Available stock: {product.stock} units
                </p>
              </CardContent>
              <CardFooter>
                <PrimaryButton
                  size="sm"
                  disabled={product.status === "out_of_stock"}
                  onClick={() => {
                    setSelectedProduct(product);
                    setQuantity(1);
                    setError(null);
                  }}
                  className="w-full"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>
                    {product.status === "out_of_stock"
                      ? "Out of stock"
                      : "Order enquiry"}
                  </span>
                </PrimaryButton>
              </CardFooter>
            </Card>
          ))}
        </div>
        )}
      </div>

      <Dialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => !open && setSelectedProduct(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Scrunchies Order Enquiry</DialogTitle>
            <DialogDescription>
              {selectedProduct?.name} ·{" "}
              {selectedProduct ? formatRwf(selectedProduct.priceRwf) : ""} each.
              We save your enquiry and contact you. You do not pay here. You can
              also email {brandConfig.email}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEnquiry} className="space-y-3" noValidate>
            <FormField id="ord-name" label="Your name" required>
              <Input
                id="ord-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="ord-phone" label="Phone" required>
                <Input
                  id="ord-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+250 7XX XXX XXX"
                />
              </FormField>
              <FormField id="ord-qty" label="Quantity" required>
                <Input
                  id="ord-qty"
                  type="number"
                  min={1}
                  max={Math.max(1, selectedProduct?.stock ?? 10)}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                />
              </FormField>
            </div>
            <FormField id="ord-email" label="Email" required>
              <Input
                id="ord-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
            <FormField id="ord-notes" label="Notes (optional)">
              <Textarea
                id="ord-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred pickup or delivery details in Kigali..."
              />
            </FormField>
            {error && (
              <p role="alert" className="text-xs font-bold text-[#B91C1C]">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <SecondaryButton
                type="button"
                size="sm"
                onClick={() => setSelectedProduct(null)}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" size="sm" loading={submitting}>
                Send Order Enquiry
              </PrimaryButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
