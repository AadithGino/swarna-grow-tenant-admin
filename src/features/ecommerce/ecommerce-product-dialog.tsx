"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { skipToken } from "@reduxjs/toolkit/query";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  dialogScrollShellClass,
} from "@/components/ui/dialog";
import { FormFieldError } from "@/src/components/common/form-field-error";
import { FieldLabel, PageHeader } from "@/src/components/common/page-parts";
import { MoneyInput, PercentInput, WeightInput } from "@/src/components/common/amount-inputs";
import { bpsToPercentText, rupeesInputToPaiseExact } from "@/src/lib/exact-money";
import { cn } from "@/lib/utils";
import { parseApiError, toastApiError } from "@/src/lib/api-error";
import { uploadFileViaPresign } from "@/src/lib/upload-via-presign";
import {
  useCompleteUploadMutation,
  useCreateEcommerceProductMutation,
  useGetEcommerceCategoriesQuery,
  useGetEcommerceTaxSettingsQuery,
  usePatchEcommerceProductMutation,
  usePresignUploadMutation,
  usePublishEcommerceProductMutation,
  useArchiveEcommerceProductMutation,
  useLazyPreviewEcommerceProductPriceQuery,
  useLazyGetEcommerceProductQuery,
  useGetEcommerceProductQuery,
} from "@/src/store/api/admin-api";
import { PricingPreviewPanel } from "@/src/features/ecommerce/ecommerce-shared";
import { useEcommerceCatalogWrite } from "@/src/features/ecommerce/ecommerce-admin-shared";
import { Switch } from "@/components/ui/switch";
import { useAppSelector } from "@/src/store/hooks";
import { hasPermission } from "@/src/lib/permissions";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import { EcommerceCatalogImage } from "@/src/features/ecommerce/ecommerce-catalog-image";
import {
  buildEcommerceProductBody,
  productRowToFormInput,
  productScheduleOriginsFromRow,
  saveActionLabel,
  type ProductFormInput,
  type ProductFormScheduleOrigins,
} from "@/src/lib/ecommerce-product-form";

type ProductRow = Record<string, any>;

function EcommerceProductDialogBody({
  product,
  onOpenChange,
  onSaved,
  layout = "dialog",
}: {
  product?: ProductRow | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
  layout?: "dialog" | "page";
}) {
  const { entitled, disabledMessage } = useEcommerceCatalogWrite();
  const categories = useGetEcommerceCategoriesQuery(undefined);
  const tax = useGetEcommerceTaxSettingsQuery();
  const defaultTax = tax.data?.defaultClassification ?? "";
  const [editorProduct, setEditorProduct] = useState<ProductRow | null>(() => product ?? null);
  const [form, setForm] = useState<ProductFormInput>(() =>
    productRowToFormInput(product, defaultTax),
  );
  const [recordVersion, setRecordVersion] = useState(product?.version ?? 1);
  const persistInFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const serverStatus =
    (editorProduct?.status as ProductFormInput["status"] | undefined) ??
    (product?.status as ProductFormInput["status"] | undefined) ??
    "DRAFT";
  const editingProductId = editorProduct?.id ?? product?.id ?? null;

  const [createProduct] = useCreateEcommerceProductMutation();
  const [patchProduct] = usePatchEcommerceProductMutation();
  const [publishProduct] = usePublishEcommerceProductMutation();
  const [archiveProduct] = useArchiveEcommerceProductMutation();
  const [presignUpload] = usePresignUploadMutation();
  const [completeUpload] = useCompleteUploadMutation();
  const [fetchPreview, previewState] = useLazyPreviewEcommerceProductPriceQuery();
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [preview, setPreview] = useState<Record<string, unknown> | null>(
    product?.pricing ?? null,
  );
  const user = useAppSelector((s) => s.session.session?.user);
  const canSendMessage = hasPermission(user, "message.send");
  const [notifyNewArrival, setNotifyNewArrival] = useState(false);
  const [notifyOffer, setNotifyOffer] = useState(false);
  const [scheduleOrigins, setScheduleOrigins] = useState<ProductFormScheduleOrigins>(() =>
    productScheduleOriginsFromRow(product),
  );
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictDraft, setConflictDraft] = useState<ProductFormInput | null>(null);
  const [discardDraftOpen, setDiscardDraftOpen] = useState(false);
  const [fetchProduct] = useLazyGetEcommerceProductQuery();
  const [makingPercentText, setMakingPercentText] = useState(() =>
    bpsToPercentText(form.makingPercentBps === "" ? null : Number(form.makingPercentBps)),
  );
  const [offerPercentText, setOfferPercentText] = useState(() =>
    bpsToPercentText(form.offerPercentBps === "" ? null : Number(form.offerPercentBps)),
  );

  useEffect(() => {
    const next = productRowToFormInput(product, defaultTax);
    setEditorProduct(product ?? null);
    setForm(next);
    setMakingPercentText(bpsToPercentText(next.makingPercentBps === "" ? null : Number(next.makingPercentBps)));
    setOfferPercentText(bpsToPercentText(next.offerPercentBps === "" ? null : Number(next.offerPercentBps)));
    setScheduleOrigins(productScheduleOriginsFromRow(product));
    setRecordVersion(product?.version ?? 1);
    setConflictDraft(null);
    setConflictOpen(false);
    setFieldError(undefined);
  }, [defaultTax, product?.id, product]);

  function describePromotion(promo: Record<string, unknown> | undefined) {
    if (!promo) return;
    if (promo.enqueued === true || promo.queued === true) {
      toast.success("Notification queued for delivery");
    } else if (promo.intentPersisted === true && promo.enqueueError) {
      toast.message("Notification saved — delivery pending", {
        description: "The server will retry sending in the background.",
      });
    } else if (promo.scheduled === true) {
      toast.message("Notification scheduled", {
        description: "It will send when the offer or sale starts.",
      });
    } else if (promo.reason) {
      toast.message("Notification not sent", { description: String(promo.reason) });
    } else if (promo.duplicate) {
      toast.message("Notification already queued");
    }
  }

  const patchForm = (patch: Partial<ProductFormInput>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  const activeCategories = (categories.data?.items ?? []).filter(
    (c: { active?: boolean }) => c.active !== false,
  );

  async function refreshPreview(productId: string) {
    try {
      const data = await fetchPreview({ productId }).unwrap();
      setPreview(data);
    } catch {
      /* optional */
    }
  }

  async function handleImagePick(file: File | null) {
    if (!file || !entitled) return;
    try {
      const uploadId = await uploadFileViaPresign(
        file,
        (input) => presignUpload(input).unwrap(),
        "ECOMMERCE_PRODUCT_IMAGE",
        (id) => completeUpload(id).unwrap(),
      );
      patchForm({ imageUploadIds: [...form.imageUploadIds, uploadId] });
      toast.success("Image uploaded");
    } catch (err) {
      toastApiError(err);
    }
  }

  async function persistProduct(opts?: { publishAfter?: boolean }) {
    if (!entitled) {
      toast.error(disabledMessage ?? "Not entitled");
      return;
    }
    if (persistInFlight.current) return;
    persistInFlight.current = true;
    setSaving(true);
    setFieldError(undefined);
    let body: Record<string, unknown>;
    try {
      body = buildEcommerceProductBody(form, scheduleOrigins);
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : "Invalid form");
      persistInFlight.current = false;
      setSaving(false);
      return;
    }
    try {
      let row: ProductRow;
      if (editingProductId) {
        const patchBody: Record<string, unknown> = { ...body, expectedVersion: recordVersion };
        if (notifyOffer && canSendMessage && serverStatus === "PUBLISHED") {
          patchBody.notification = { enabled: true, kind: "OFFER" };
        }
        row = await patchProduct({
          productId: editingProductId,
          body: patchBody,
        }).unwrap();
        describePromotion(row.promotion as Record<string, unknown> | undefined);
      } else {
        row = await createProduct(body).unwrap();
      }
      setEditorProduct(row);
      setRecordVersion(row.version);
      setForm((prev) => ({
        ...prev,
        status: (row.status as ProductFormInput["status"]) ?? prev.status,
      }));
      setScheduleOrigins(productScheduleOriginsFromRow(row));
      setPreview(row.pricing ?? preview);
      if (opts?.publishAfter) {
        try {
          row = await publishProduct({
            productId: row.id,
            expectedVersion: row.version,
            ...(notifyNewArrival && canSendMessage
              ? {
                  notification: { enabled: true },
                  idempotencyKey: newIdempotencyKey(),
                }
              : {}),
          }).unwrap();
          setEditorProduct(row);
          setRecordVersion(row.version);
          setForm((prev) => ({
            ...prev,
            status: (row.status as ProductFormInput["status"]) ?? "PUBLISHED",
          }));
          setPreview(row.pricing ?? preview);
          toast.success("Published");
          describePromotion(row.promotion as Record<string, unknown> | undefined);
          setScheduleOrigins(productScheduleOriginsFromRow(row));
          onSaved?.();
          onOpenChange(false);
          return;
        } catch (publishErr) {
          const parsed = parseApiError(publishErr);
          if (parsed.code === "VERSION_CONFLICT") {
            setConflictDraft({ ...form });
            setConflictOpen(true);
            setFieldError(
              "Publish conflict — your draft is saved. Load the latest version, review, then publish again.",
            );
          }
          toastApiError(publishErr);
          return;
        }
      }
      await refreshPreview(row.id);
      toast.success(serverStatus === "PUBLISHED" ? "Changes saved" : "Draft saved");
      onSaved?.();
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.code === "VERSION_CONFLICT") {
        setConflictDraft({ ...form });
        setConflictOpen(true);
        setFieldError(
          "This product was updated elsewhere. Reload the latest version, review your edits, then save again.",
        );
      }
      toastApiError(err);
    } finally {
      persistInFlight.current = false;
      setSaving(false);
    }
  }

  async function reloadProductAfterConflict(discardDraft = false) {
    if (!editingProductId) {
      setConflictOpen(false);
      return;
    }
    try {
      const savedDraft = discardDraft ? null : conflictDraft;
      const latest = await fetchProduct({ productId: editingProductId }).unwrap();
      const latestForm = productRowToFormInput(latest, defaultTax);
      setForm(latestForm);
      setScheduleOrigins(productScheduleOriginsFromRow(latest));
      setEditorProduct(latest);
      setRecordVersion(latest.version ?? recordVersion);
      setPreview(latest.pricing ?? preview);
      setFieldError(undefined);
      setConflictOpen(false);
      if (savedDraft && !discardDraft) {
        toast.message("Latest version loaded", {
          description: "Your previous edits were kept in memory — reapply fields manually before saving.",
        });
        setConflictDraft(savedDraft);
      } else {
        setConflictDraft(null);
        toast.message("Loaded latest product version");
      }
    } catch (err) {
      toastApiError(err);
    }
  }

  function reapplyConflictDraft() {
    if (!conflictDraft) return;
    setForm(conflictDraft);
    toast.message("Restored your draft edits", {
      description: "Compare with the loaded server version, then save using the current version number.",
    });
  }

  async function archive() {
    if (!editingProductId) return;
    try {
      await archiveProduct({
        productId: editingProductId,
        expectedVersion: recordVersion,
      }).unwrap();
      toast.success("Archived");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toastApiError(err);
    }
  }

  const isArchived = form.status === "ARCHIVED";
  const silverMode = form.priceMode === "SILVER_RATE_BASED";
  const rateMode = form.priceMode !== "FIXED";
  const selectedCategory = activeCategories.find((c) => String(c.id) === form.categoryId);
  const activeTaxRates = (tax.data?.rates ?? []).filter((r: { active?: boolean }) => r.active !== false) as {
    code: string;
    label?: string;
  }[];
  const card = "rounded-xl border border-line bg-white";
  const cardHead = "border-b border-line-soft px-5 py-3.5";
  const cardTitle = "text-[0.95rem] font-semibold text-ink";
  const cardHint = "mt-0.5 text-[0.8rem] text-ink-muted";

  const essentials = (
    <section className={card} aria-labelledby="pf-essentials">
      <div className={cardHead}>
        <h3 id="pf-essentials" className={cardTitle}>Essentials</h3>
        <p className={cardHint}>What customers see first, and how the price is worked out.</p>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldLabel>Name</FieldLabel>
          <Input value={form.name} onChange={(e) => patchForm({ name: e.target.value })} placeholder="22K temple necklace" />
        </div>
        <div>
          <FieldLabel>Category</FieldLabel>
          <Select value={form.categoryId || "__none"} onValueChange={(v) => patchForm({ categoryId: v === "__none" ? "" : v })}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Uncategorised" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">Uncategorised</SelectItem>
              {activeCategories.map((c) => (
                <SelectItem key={String(c.id)} value={String(c.id)}>
                  {String(c.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <FieldLabel>How is it priced?</FieldLabel>
          <div role="radiogroup" aria-label="Price mode" className="grid h-10 grid-cols-3 rounded-xl border border-line bg-surface-soft p-1 text-[0.85rem]">
            {(
              [
                ["GOLD_RATE_BASED", "Gold rate"],
                ["SILVER_RATE_BASED", "Silver rate"],
                ["FIXED", "Fixed price"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={form.priceMode === value}
                onClick={() => patchForm(value === form.priceMode || value === "FIXED"
                  ? { priceMode: value }
                  : { priceMode: value, purity: value === "SILVER_RATE_BASED" ? "999" : "22K", weightGrams: "" })}
                className={cn(
                  "rounded-lg font-medium transition-colors",
                  form.priceMode === value ? "bg-white text-ink shadow-sm" : "text-ink-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {rateMode ? (
          <>
            <div>
              <FieldLabel>Purity</FieldLabel>
              <Select value={form.purity} onValueChange={(v) => patchForm({ purity: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(silverMode ? ["925", "999"] : ["18K", "22K", "24K"]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <FieldLabel>Net {silverMode ? "silver" : "gold"} weight</FieldLabel>
              <WeightInput value={form.weightGrams} onValueChange={(v) => patchForm({ weightGrams: v })} placeholder="12.500" />
            </div>
            <div>
              <FieldLabel>Making charge</FieldLabel>
              <Select
                value={form.makingChargeMode}
                onValueChange={(v) => patchForm({ makingChargeMode: v as ProductFormInput["makingChargeMode"] })}
              >
                <SelectTrigger className="w-full" aria-label="Making charge type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PERCENT_OF_GOLD">% of metal value</SelectItem>
                  <SelectItem value="PER_GRAM_PAISE">₹ per gram</SelectItem>
                  <SelectItem value="FIXED_PAISE">Fixed ₹</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <FieldLabel>
                {form.makingChargeMode === "PERCENT_OF_GOLD"
                  ? "Making charge (%)"
                  : form.makingChargeMode === "PER_GRAM_PAISE"
                    ? "Making per gram"
                    : "Making charge"}
              </FieldLabel>
              {form.makingChargeMode === "PERCENT_OF_GOLD" ? (
                <PercentInput
                  value={makingPercentText}
                  onValueChange={(v) => {
                    setMakingPercentText(v);
                    patchForm({ makingPercentBps: percentTextToBpsText(v) });
                  }}
                  placeholder="12"
                  aria-label="Making charge percent"
                />
              ) : form.makingChargeMode === "PER_GRAM_PAISE" ? (
                <MoneyInput value={form.makingPerGramRupee} onValueChange={(v) => patchForm({ makingPerGramRupee: v })} placeholder="450" />
              ) : (
                <MoneyInput value={form.makingFixedRupee} onValueChange={(v) => patchForm({ makingFixedRupee: v })} placeholder="2,500" />
              )}
            </div>
            <p className="text-[0.78rem] text-ink-muted sm:col-span-2">
              Making always shows as its own line on the bill and is taxed with the gold.
            </p>
          </>
        ) : (
          <div>
            <FieldLabel>Price</FieldLabel>
            <MoneyInput value={form.baseRupee} onValueChange={(v) => patchForm({ baseRupee: v })} placeholder="24,999" />
            <p className="mt-1 text-[0.78rem] text-ink-muted">Includes everything. Gold rate changes don&apos;t move it.</p>
          </div>
        )}
      </div>
    </section>
  );

  const photos = (
    <section className={card} aria-labelledby="pf-photos">
      <div className={cardHead}>
        <h3 id="pf-photos" className={cardTitle}>Photos</h3>
        <p className={cardHint}>The first photo is the cover in the shop. Use the arrows to reorder.</p>
      </div>
      <div className="p-5">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {form.imageUploadIds.map((id, index) => (
            <div key={id} className="relative aspect-square overflow-hidden rounded-lg border border-line">
              <EcommerceCatalogImage uploadId={id} channel="admin" alt="" fill className="rounded-lg" />
              {index === 0 ? (
                <span className="absolute bottom-1 left-1 rounded bg-white/90 px-1.5 py-0.5 text-[0.65rem] font-semibold text-ink">Cover</span>
              ) : null}
              <div className="absolute left-1 top-1 flex flex-col gap-1">
                <Button type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" disabled={index === 0} aria-label="Move earlier"
                  onClick={() => {
                    const next = [...form.imageUploadIds];
                    [next[index - 1], next[index]] = [next[index], next[index - 1]];
                    patchForm({ imageUploadIds: next });
                  }}>↑</Button>
                <Button type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" disabled={index === form.imageUploadIds.length - 1} aria-label="Move later"
                  onClick={() => {
                    const next = [...form.imageUploadIds];
                    [next[index], next[index + 1]] = [next[index + 1], next[index]];
                    patchForm({ imageUploadIds: next });
                  }}>↓</Button>
              </div>
              <Button type="button" size="sm" variant="secondary" className="absolute right-1 top-1 h-7 px-2 text-xs"
                onClick={() => patchForm({ imageUploadIds: form.imageUploadIds.filter((x) => x !== id) })}>
                Remove
              </Button>
            </div>
          ))}
          <label className={cn(
            "flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line bg-surface-soft text-center text-[0.8rem] text-ink-muted hover:border-wine/40",
            !entitled && "pointer-events-none opacity-60",
          )}>
            <span className="text-lg leading-none text-wine">+</span>
            Add photo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={!entitled}
              aria-label="Upload image"
              onChange={(e) => {
                void handleImagePick(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
    </section>
  );

  const stonesCard = rateMode ? (
    <details className={cn(card, "group")} open={form.stones.length > 0 || Boolean(form.otherChargesRupee)}>
      <summary className={cn(cardHead, "cursor-pointer list-none")}>
        <span className={cardTitle}>Stones & other charges</span>
        <span className={cn(cardHint, "block")}>
          {form.stones.length ? `${form.stones.length} stone line${form.stones.length === 1 ? "" : "s"}` : "Optional. Add stones, hallmarking or other fixed charges."}
        </span>
      </summary>
      <div className="space-y-3 p-5">
        {form.stones.map((row, index) => (
          <div key={`stone-${index}`} className="grid grid-cols-[1fr_9rem_auto] gap-2">
            <Input placeholder="Stone, e.g. Ruby" aria-label="Stone name" value={row.name}
              onChange={(e) => {
                const stones = [...form.stones];
                stones[index] = { ...stones[index], name: e.target.value };
                patchForm({ stones });
              }} />
            <MoneyInput placeholder="Charge" aria-label="Stone charge" value={row.chargeRupee}
              onValueChange={(v) => {
                const stones = [...form.stones];
                stones[index] = { ...stones[index], chargeRupee: v };
                patchForm({ stones });
              }} />
            <Button type="button" variant="ghost" size="sm" aria-label="Remove stone"
              onClick={() => patchForm({ stones: form.stones.filter((_, i) => i !== index) })}>
              ×
            </Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => patchForm({ stones: [...form.stones, { name: "", chargeRupee: "" }] })}>
          Add stone
        </Button>
        <div className="max-w-xs pt-2">
          <FieldLabel>Other charges</FieldLabel>
          <MoneyInput value={form.otherChargesRupee} onValueChange={(v) => patchForm({ otherChargesRupee: v })} placeholder="0" />
        </div>
      </div>
    </details>
  ) : null;

  const hasLegacySale = !rateMode && Boolean(form.saleRupee);
  const discountCard = (
    <section className={card} aria-labelledby="pf-discount">
      <div className={cardHead}>
        <h3 id="pf-discount" className={cardTitle}>Discount</h3>
        <p className={cardHint}>
          {rateMode ? "Take money off the making charge, for a set time if you like." : "Sell at a lower price, for a set time if you like."} Price changes apply to new orders only.
        </p>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        {rateMode ? (
          <>
            <div>
              <FieldLabel>Discount type</FieldLabel>
              <Select
                value={form.offerType || "__none"}
                onValueChange={(v) => patchForm({ offerType: v === "__none" ? "" : (v as ProductFormInput["offerType"]) })}
              >
                <SelectTrigger className="w-full" aria-label="Discount type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">No discount</SelectItem>
                  <SelectItem value="PERCENT_OFF">% off making</SelectItem>
                  <SelectItem value="FIXED_PAISE_OFF">₹ off making</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.offerType === "FIXED_PAISE_OFF" ? (
              <div>
                <FieldLabel>Amount off</FieldLabel>
                <MoneyInput value={form.offerValueRupee} onValueChange={(v) => patchForm({ offerValueRupee: v })} placeholder="500" />
              </div>
            ) : form.offerType === "PERCENT_OFF" ? (
              <div>
                <FieldLabel>Discount (%)</FieldLabel>
                <PercentInput
                  value={offerPercentText}
                  onValueChange={(v) => {
                    setOfferPercentText(v);
                    patchForm({ offerPercentBps: percentTextToBpsText(v) });
                  }}
                  placeholder="10"
                  aria-label="Discount percent"
                />
              </div>
            ) : (
              <div />
            )}
            {form.offerType ? (
              <>
                <div>
                  <FieldLabel>Starts (optional)</FieldLabel>
                  <Input type="datetime-local" value={form.offerStartsAt} onChange={(e) => patchForm({ offerStartsAt: e.target.value })} />
                </div>
                <div>
                  <FieldLabel>Ends (optional)</FieldLabel>
                  <Input type="datetime-local" value={form.offerEndsAt} onChange={(e) => patchForm({ offerEndsAt: e.target.value })} />
                </div>
              </>
            ) : null}
          </>
        ) : (
          <>
            <div>
              <FieldLabel>Discounted price (optional)</FieldLabel>
              <MoneyInput value={form.saleRupee} onValueChange={(v) => patchForm({ saleRupee: v })} placeholder="Leave empty for no discount" />
            </div>
            <div />
            {form.saleRupee || hasLegacySale ? (
              <>
                <div>
                  <FieldLabel>Starts (optional)</FieldLabel>
                  <Input type="datetime-local" value={form.saleStartsAt} onChange={(e) => patchForm({ saleStartsAt: e.target.value })} />
                </div>
                <div>
                  <FieldLabel>Ends (optional)</FieldLabel>
                  <Input type="datetime-local" value={form.saleEndsAt} onChange={(e) => patchForm({ saleEndsAt: e.target.value })} />
                </div>
              </>
            ) : null}
          </>
        )}
        {(rateMode ? form.offerType : form.saleRupee) ? (
          <p className="text-[0.78rem] text-ink-muted sm:col-span-2">Times are India time.</p>
        ) : null}
      </div>
    </section>
  );

  const moreOptions = (
    <details className={card}>
      <summary className={cn(cardHead, "cursor-pointer list-none border-b-0")}>
        <span className={cardTitle}>More options</span>
        <span className={cn(cardHint, "block")}>Description, SKU, web address, tax type and scheme purchases.</span>
      </summary>
      <div className="grid gap-4 border-t border-line-soft p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldLabel>Description</FieldLabel>
          <textarea
            className="flex min-h-24 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            value={form.description}
            onChange={(e) => patchForm({ description: e.target.value })}
          />
        </div>
        <div>
          <FieldLabel>SKU (optional)</FieldLabel>
          <Input value={form.sku} onChange={(e) => patchForm({ sku: e.target.value })} placeholder="Filled in for you if empty" />
        </div>
        <div>
          <FieldLabel>Web address (optional)</FieldLabel>
          <Input value={form.slug} onChange={(e) => patchForm({ slug: e.target.value })} placeholder={slugify(form.name) || "made from the name"} />
        </div>
        <div>
          <FieldLabel>Tax type</FieldLabel>
          <Select value={form.taxClassification || "__none"} onValueChange={(v) => patchForm({ taxClassification: v === "__none" ? "" : v })}>
            <SelectTrigger className="w-full" aria-label="Tax type">
              <SelectValue placeholder="Shop default" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">Shop default</SelectItem>
              {activeTaxRates.map((r) => (
                <SelectItem key={r.code} value={r.code}>
                  {r.label ?? r.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!activeTaxRates.length ? (
            <p className="mt-1 text-[0.78rem] text-ink-muted">
              Set up GST in <Link href="/settings/business-gst" className="font-semibold text-wine hover:underline">Business &amp; GST</Link> first.
            </p>
          ) : null}
        </div>
        <div>
          <FieldLabel>Matured scheme purchases</FieldLabel>
          <Select value={form.schemePurchasePolicy ?? "INHERIT"}
            onValueChange={(value) => patchForm({ schemePurchasePolicy: value as ProductFormInput["schemePurchasePolicy"] })}>
            <SelectTrigger className="w-full" aria-label="Matured scheme purchases"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="INHERIT">Same as category</SelectItem>
              <SelectItem value="ALLOW">Allow</SelectItem>
              <SelectItem value="DISALLOW">Don&apos;t allow</SelectItem>
            </SelectContent>
          </Select>
          <p className="mt-1 text-[0.78rem] text-ink-muted">
            {(form.schemePurchasePolicy ?? "INHERIT") === "INHERIT"
              ? selectedCategory?.schemePurchaseAllowed === true
                ? "The category allows it."
                : "The category doesn't allow it, or no category is picked."
              : form.schemePurchasePolicy === "ALLOW" ? "Allowed for this product." : "Not allowed for this product."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={form.featured} disabled={!entitled} onChange={(e) => patchForm({ featured: e.target.checked })} />
          Show in Featured on the shop
        </label>
      </div>
    </details>
  );

  const notices = (
    <>
      <FormFieldError message={fieldError} />
      {conflictDraft && !conflictOpen ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" data-testid="product-conflict-recovery-panel">
          <p className="font-semibold">Your edits are kept</p>
          <p className="mt-1 text-xs">
            The form shows the latest saved version. Put your edits back with the button below, check them, then save.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={reapplyConflictDraft}>Put my edits back</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setDiscardDraftOpen(true)}>Discard my edits</Button>
          </div>
        </div>
      ) : null}
    </>
  );

  const pushToggles = (
    <>
      {canSendMessage && serverStatus !== "PUBLISHED" && !isArchived ? (
        <label className="flex items-start justify-between gap-3 text-sm">
          <span>
            <span className="block font-medium text-ink">Tell customers when it&apos;s published</span>
            <span className="block text-[0.78rem] text-ink-muted">One push, the first time it goes live.</span>
          </span>
          <Switch checked={notifyNewArrival} onCheckedChange={setNotifyNewArrival} />
        </label>
      ) : null}
      {canSendMessage && serverStatus === "PUBLISHED" && !isArchived ? (
        <label className="flex items-start justify-between gap-3 text-sm">
          <span>
            <span className="block font-medium text-ink">Tell customers about the discount</span>
            <span className="block text-[0.78rem] text-ink-muted">Sends a push when you save a new discount.</span>
          </span>
          <Switch checked={notifyOffer} onCheckedChange={setNotifyOffer} />
        </label>
      ) : null}
    </>
  );

  const statusLine = (
    <p className="text-[0.82rem] text-ink-muted">
      Status: <span className="font-semibold text-ink">{isArchived ? "Archived" : serverStatus === "PUBLISHED" ? "Live in the shop" : "Draft, not in the shop"}</span>
    </p>
  );

  const priceCard = (
    <section className={card} aria-labelledby="pf-price" data-tour="product:price">
      <div className={cardHead}>
        <h3 id="pf-price" className={cardTitle}>Price</h3>
        <p className={cardHint}>{editingProductId ? "Worked out from today's store rate. Save to refresh." : "Shows after you save the draft."}</p>
      </div>
      <div className="p-5">
        {previewState.isFetching ? <p className="text-sm text-muted-foreground">Working out the price…</p> : <PricingPreviewPanel pricing={preview as any} />}
      </div>
    </section>
  );

  const actionButtons = (
    <>
      {serverStatus === "PUBLISHED" && !isArchived ? (
        <Button type="button" variant="outline" disabled={!entitled} onClick={archive}>
          Archive
        </Button>
      ) : null}
      {!isArchived ? (
        <>
          <Button type="button" variant="secondary" data-tour="product:save" disabled={!entitled || saving} onClick={() => persistProduct()}>
            {saveActionLabel(serverStatus)}
          </Button>
          {serverStatus !== "PUBLISHED" ? (
            <Button type="button" data-tour="product:publish" disabled={!entitled || saving} onClick={() => persistProduct({ publishAfter: true })}>
              Publish
            </Button>
          ) : null}
        </>
      ) : null}
    </>
  );

  const alerts = (
    <>
      <AlertDialog open={conflictOpen} onOpenChange={setConflictOpen}>
        <AlertDialogContent data-testid="product-version-conflict-alert">
          <AlertDialogHeader>
            <AlertDialogTitle>Someone else changed this product</AlertDialogTitle>
            <AlertDialogDescription>
              Your edits are kept. Load the latest version, put your edits back if you still want them, then save.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            {conflictDraft ? (
              <Button type="button" variant="secondary" onClick={reapplyConflictDraft}>Put my edits back</Button>
            ) : null}
            <AlertDialogAction onClick={() => void reloadProductAfterConflict(false)}>Load latest version</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={discardDraftOpen} onOpenChange={setDiscardDraftOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your edits?</AlertDialogTitle>
            <AlertDialogDescription>The latest saved version stays in the form.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my edits</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConflictDraft(null);
                setDiscardDraftOpen(false);
                toast.message("Edits discarded");
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  const title = editingProductId ? form.name || "Edit product" : "Add a product";
  const mainColumn = (
    <div className="min-w-0 space-y-5">
      {!entitled ? <p className="text-sm text-amber-800">{disabledMessage}</p> : null}
      {essentials}
      {photos}
      {stonesCard}
      {discountCard}
      {moreOptions}
      {notices}
    </div>
  );

  if (layout === "page") {
    return (
      <div className="space-y-5" data-tour="product:page">
        <PageHeader
          back={{ href: "/ecommerce/catalog", label: "Products" }}
          eyebrow="Online store"
          title={title}
          description="Fill in the essentials and save a draft. Publish when the price looks right."
        />
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
          {mainColumn}
          <aside className="space-y-4 lg:sticky lg:top-20">
            {priceCard}
            <div className={cn(card, "space-y-4 p-5")}>
              {statusLine}
              {pushToggles}
              <div className="flex flex-wrap gap-2 [&>button]:flex-1">{actionButtons}</div>
            </div>
          </aside>
        </div>
        {alerts}
      </div>
    );
  }

  return (
    <>
      <DialogContent className={`${dialogScrollShellClass} sm:max-w-5xl`} data-tour="product:dialog">
        <DialogBody className="overflow-y-auto pb-2">
          <DialogHeader className="text-left">
            <DialogTitle className="text-2xl">{title}</DialogTitle>
            <DialogDescription>Fill in the essentials and save a draft. Publish when the price looks right.</DialogDescription>
          </DialogHeader>
          <div className="grid items-start gap-5 py-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
            {mainColumn}
            <div className="space-y-4">
              {priceCard}
              <div className={cn(card, "space-y-4 p-5")}>
                {statusLine}
                {pushToggles}
              </div>
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {actionButtons}
        </DialogFooter>
      </DialogContent>
      {alerts}
    </>
  );
}

/** "Temple Necklace 22K" → "temple-necklace-22k" (shown as a hint; the server makes the real one). */
function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** "2.5" → "250" (basis points as text, which the form stores). Empty stays empty. */
function percentTextToBpsText(text: string) {
  if (!text.trim()) return "";
  const bps = rupeesInputToPaiseExact(text);
  return bps == null ? "" : String(bps);
}

export function EcommerceProductDialog({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: ProductRow | null;
  onSaved?: () => void;
}) {
  const tax = useGetEcommerceTaxSettingsQuery();
  const defaultTax = tax.data?.defaultClassification ?? "";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <EcommerceProductDialogBody
          key={`${product?.id ?? "new"}|${defaultTax}`}
          product={product}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

/** The product form as its own page: /ecommerce/products/new or /ecommerce/products/:id. */
export function EcommerceProductEditorPage({ productId }: { productId?: string }) {
  const router = useRouter();
  const tax = useGetEcommerceTaxSettingsQuery();
  const productQuery = useGetEcommerceProductQuery(productId ? { productId } : skipToken);
  const defaultTax = tax.data?.defaultClassification ?? "";
  if (tax.isLoading || (productId && productQuery.isLoading)) return <PageSkeleton cards={3} />;
  if (productId && productQuery.isError) return <QueryError error={productQuery.error} onRetry={productQuery.refetch} />;
  const product = productId ? (productQuery.data as ProductRow | undefined) ?? null : null;
  return (
    <EcommerceProductDialogBody
      key={`${product?.id ?? "new"}|${defaultTax}`}
      layout="page"
      product={product}
      onOpenChange={(open) => {
        if (!open) router.push("/ecommerce/catalog");
      }}
    />
  );
}
