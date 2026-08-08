import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  type LockedFields,
  type EditableFields,
  type StoredInvoice,
  defaultEditableFields,
  createInvoice,
  saveNewVersion,
  getLatestInvoiceForTrip,
} from "@/lib/invoice-store";
import { InvoicePreview } from "./InvoicePreview";
import { supabase } from "@/integrations/supabase/client";
import {
  getUserInvoiceTemplate,
  upsertUserInvoiceTemplate,
} from "@/services/invoiceTemplateService";
import { uploadDocumentFile, saveDocumentRecord, ENABLE_INVOICE_VAULT } from "@/lib/document-vault-store";
import { syncCockpitToERP } from "@/lib/erp-store";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Trip {
  id: string;
  client: string;
  truck: string;
  origin: string;
  destination: string;
  tons: number;
  freight: number;
  tax: number;
  total: number;
  status: string;
  material?: string;
  trip_date?: string;
}

interface InvoiceEditorModalProps {
  trip: Trip;
  onClose: () => void;
  onSaved: () => void;
}

type EditorTab = "edit" | "preview";

// ---------------------------------------------------------------------------
// Locked field display component
// ---------------------------------------------------------------------------

function LockedField({ label, value }: { label: string; value: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50 flex items-center gap-1.5">
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" className="opacity-50">
          <rect
            x="3"
            y="7"
            width="10"
            height="8"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
          <path d="M5 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
        {label}
      </span>
      <div className="rounded-md px-4 py-3 text-sm bg-white/[0.03] border border-white/[0.06] text-white/40 cursor-not-allowed select-none">
        {value}
      </div>
      <span className="text-[9px] text-white/25 italic">Edit from Billing Software to modify</span>
    </label>
  );
}

// ---------------------------------------------------------------------------
// Editable field component
// ---------------------------------------------------------------------------

function EditField({
  label,
  value,
  onChange,
  multiline = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50 flex items-center gap-1.5">
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" className="opacity-50">
          <path
            d="M11.5 1.5l3 3-9 9H2.5v-3l9-9z"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>
        {label}
      </span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="liquid-glass rounded-md px-4 py-3 text-sm placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/20 resize-y"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="liquid-glass rounded-md px-4 py-3 text-sm placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/20"
        />
      )}
    </label>
  );
}

// ---------------------------------------------------------------------------
// Section header component
// ---------------------------------------------------------------------------

function SectionHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4 mt-6 first:mt-0">
      <div className="text-xs font-semibold uppercase tracking-[0.15em] text-white/70">{title}</div>
      {description && <div className="text-[10px] text-white/35 mt-1">{description}</div>}
      <div className="mt-2 h-px bg-gradient-to-r from-white/10 to-transparent" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Editor Modal
// ---------------------------------------------------------------------------

export function InvoiceEditorModal({ trip, onClose, onSaved }: InvoiceEditorModalProps) {
  const invoiceNumber = `FN-${trip.id.slice(0, 6).toUpperCase()}`;

  // Build locked fields from the billing data
  const lockedFields: LockedFields = {
    invoiceNumber,
    client: trip.client,
    route: `${trip.origin} → ${trip.destination}`,
    truck: trip.truck,
    tons: trip.tons,
    freight: trip.freight,
    gst: trip.tax,
    total: trip.total,
    status: trip.status,
  };

  const [existingInvoice, setExistingInvoice] = useState<StoredInvoice | null>(null);
  const [editableFields, setEditableFields] = useState<EditableFields>(defaultEditableFields());
  const [tab, setTab] = useState<EditorTab>("edit");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [locking, setLocking] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const printRef = useRef<HTMLDivElement>(null);

  // Fetch invoice details and template asynchronously on mount
  useEffect(() => {
    async function initData() {
      setLoading(true);
      try {
        console.log(`[Invoice Editor] Mounting editor modal for trip: ${trip.id}`);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          setUserId(user.id);
        }

        const latest = await getLatestInvoiceForTrip(trip.id);
        if (latest) {
          console.log(
            `[Invoice Editor] Found existing invoice v${latest.version} for trip ${trip.id}. Loading editable fields.`,
          );
          setExistingInvoice(latest);
          setEditableFields(latest.editableFields);
        } else {
          // New invoice: prefill with user template from Supabase directly
          if (user) {
            console.log(
              `[Invoice Editor] Querying template directly from Supabase for user: ${user.id}`,
            );
            const { data: template, error } = await (supabase as any)
              .from("user_invoice_templates")
              .select("*")
              .eq("user_id", user.id)
              .maybeSingle();

            if (error) {
              console.error("[Invoice Editor] Error querying user template directly:", {
                userId: user.id,
                code: error.code,
                message: error.message,
                details: error.details,
                hint: error.hint,
              });
            }

            if (template) {
              console.log(
                "[Invoice Editor] Direct template retrieved. Injecting autofill states:",
                template,
              );
              setEditableFields((prev) => ({
                ...prev,
                companyName: template.company_name ?? prev.companyName,
                companyAddress: template.company_address ?? prev.companyAddress,
                companyContact: template.contact_info ?? prev.companyContact,
                companyGSTIN: template.gstin ?? prev.companyGSTIN,
                companyPAN: template.pan ?? prev.companyPAN,
                companyLicense: template.license_no ?? prev.companyLicense,
                bankName: template.bank_account_name ?? prev.bankName,
                bankAccount: template.account_ifsc ?? prev.bankAccount,
                bankIFSC: template.account_ifsc ?? prev.bankIFSC,
                bankUPI: template.upi_id_node ?? prev.bankUPI,
                logoDataUrl: template.logo_url ?? prev.logoDataUrl,
                stampDataUrl: template.stamp_url ?? prev.stampDataUrl,
                signatureDataUrl: template.signature_url ?? prev.signatureDataUrl,
                watermarkDataUrl: template.watermark_url ?? prev.watermarkDataUrl,
              }));
            } else {
              console.log(
                "[Invoice Editor] No user template found in Supabase. Falling back to defaults.",
              );
            }
          }
        }
      } catch (err) {
        console.error("[Invoice Editor] Exception inside initData mount lifecycle:", err);
      } finally {
        setLoading(false);
      }
    }
    initData();
  }, [trip.id]);

  // Helper to resize and compress uploaded PNG/JPG files to avoid local storage quota limits
  const resizeAndCompressImage = (
    file: File,
    maxWidth: number,
    maxHeight: number,
    quality = 0.85,
  ): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => {
          resolve(e.target?.result as string);
        };
        img.src = e.target?.result as string;
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const updateField = useCallback((key: keyof EditableFields, value: string) => {
    setEditableFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  // Helper to read uploaded file as data URL and store in editable fields
  const handleFileUpload = useCallback(
    async (key: keyof EditableFields, file?: File) => {
      if (!file) {
        updateField(key, "");
        return;
      }
      setError(null);
      setUploadingKey(key);
      try {
        const { data: userData } = await supabase.auth.getUser();
        const user = userData.user;
        if (!user) {
          throw new Error("Session expired or user not authenticated.");
        }

        let fileToUpload: File | Blob = file;
        let base64Fallback = "";

        if (file.type !== "image/svg+xml") {
          let maxW = 500;
          let maxH = 500;
          if (key === "logoDataUrl") {
            maxW = 400;
            maxH = 400;
          } else if (key === "stampDataUrl" || key === "signatureDataUrl") {
            maxW = 250;
            maxH = 250;
          }

          const compressedDataUrl = await resizeAndCompressImage(file, maxW, maxH, 0.75);
          base64Fallback = compressedDataUrl;
          const res = await fetch(compressedDataUrl);
          fileToUpload = await res.blob();
        } else {
          // SVG fallback
          base64Fallback = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.onerror = (err) => reject(err);
            reader.readAsDataURL(file);
          });
        }

        const fileExt = file.name.split(".").pop() || "png";
        const fileName = `${user.id}/${key}_${Date.now()}.${fileExt}`;

        console.log(`[Storage Upload] Uploading ${key} to bucket 'branding' at: ${fileName}`);
        try {
          const { data: uploadData, error: uploadErr } = await supabase.storage
            .from("branding")
            .upload(fileName, fileToUpload, {
              cacheControl: "3600",
              upsert: true,
            });

          if (uploadErr) {
            console.warn(
              `[Storage Upload] Upload failed for key '${key}' on bucket 'branding', falling back to Base64:`,
              uploadErr,
            );
            updateField(key, base64Fallback);
          } else {
            const { data: urlData } = supabase.storage.from("branding").getPublicUrl(fileName);

            const publicUrl = urlData.publicUrl;
            console.log(`[Storage Upload] Successfully uploaded ${key} to ${publicUrl}`);
            updateField(key, publicUrl);
          }
        } catch (uploadException) {
          console.warn(
            `[Storage Upload] Upload exception for key '${key}', falling back to Base64:`,
            uploadException,
          );
          updateField(key, base64Fallback);
        }
        setUploadingKey(null);
      } catch (err: any) {
        console.error("[Storage Upload] Upload failed with exception:", err);
        setError("Failed to upload branding asset: " + (err.message || err));
        setUploadingKey(null);
      }
    },
    [updateField],
  );

  // Build a preview invoice object
  const previewInvoice: StoredInvoice = {
    id: existingInvoice?.id ?? "preview",
    tripId: trip.id,
    invoiceNumber,
    version: existingInvoice ? existingInvoice.version + 1 : 1,
    createdAt: new Date().toISOString(),
    lastEditedAt: new Date().toISOString(),
    lockedFields,
    editableFields,
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      console.log(
        `[Invoice Editor] Initiating save. Trip: ${trip.id}, existing invoice ID: ${existingInvoice?.id ?? "None"}`,
      );
      let savedInvoice: StoredInvoice;
      if (existingInvoice) {
        savedInvoice = await saveNewVersion(trip.id, lockedFields, editableFields);
      } else {
        savedInvoice = await createInvoice(trip.id, lockedFields, editableFields);
      }
      console.log(`[Invoice Editor] Save successful. New invoice details:`, savedInvoice);
      setExistingInvoice(savedInvoice);
      setSaved(true);
      onSaved();
      setTimeout(() => setSaved(false), 2000);

      // Auto-save the template silently in the background
      if (userId) {
        console.log(`[Invoice Editor] Silently auto-saving template profile for user: ${userId}`);
        const templateSaved = await upsertUserInvoiceTemplate(userId, editableFields);
        console.log(
          `[Invoice Editor] Template profile auto-save status: ${templateSaved ? "SUCCESS" : "FAILED"}`,
        );
      }

      // Proactively synchronize trip, vehicle and customer records into ERP tables
      try {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("tenant_id")
          .eq("id", userId || "")
          .maybeSingle();
        const tId = profileData?.tenant_id || userId;
        if (tId) {
          await syncCockpitToERP(tId, {
            id: trip.id,
            client: lockedFields.client,
            truck: lockedFields.truck,
            origin: trip.origin,
            destination: trip.destination,
            material: trip.material || "General freight",
            tons: lockedFields.tons,
            freight: lockedFields.freight,
            tax: lockedFields.gst,
            total: lockedFields.total,
            status: lockedFields.status,
            trip_date: trip.trip_date || new Date().toISOString()
          });
        }
      } catch (syncErr) {
        console.warn("[Invoice Editor] Sync to ERP failed:", syncErr);
      }

      return true;
    } catch (err: any) {
      console.error("[Invoice Editor] Database save failed:", {
        tripId: trip.id,
        userId,
        error: err,
        message: err?.message || err,
      });
      setError("Save failed: " + (err.message || err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const generateAndUploadPDF = async (savedInvoice: StoredInvoice) => {
    // 1. Ensure printContent is available by switching to preview tab if needed
    const wasEditTab = tab === "edit";
    if (wasEditTab) {
      setTab("preview");
    }

    // A small delay to let React render the DOM element
    await new Promise((resolve) => setTimeout(resolve, 300));

    const printContent = document.getElementById("invoice-print-area");
    if (!printContent) {
      throw new Error("Invoice preview content was not found.");
    }

    // 2. Generate PDF via html2canvas and jsPDF with stylesheet pre-filtering and getComputedStyle proxy (handling oklch colors)
    const disabledSheets: any[] = [];
    const originalGetComputedStyle = window.getComputedStyle;

    try {
      // 2a. Pre-filter stylesheets
      for (let i = 0; i < document.styleSheets.length; i++) {
        const sheet = document.styleSheets[i];
        try {
          const rules = sheet.cssRules || sheet.rules;
          let hasOklch = false;
          if (rules) {
            for (let j = 0; j < rules.length; j++) {
              if (rules[j].cssText && rules[j].cssText.includes("oklch")) {
                hasOklch = true;
                break;
              }
            }
          }
          if (hasOklch) {
            sheet.disabled = true;
            disabledSheets.push(sheet);
          }
        } catch (e) {
          try {
            sheet.disabled = true;
            disabledSheets.push(sheet);
          } catch (err) {}
        }
      }

      // 2b. Proxy getComputedStyle to intercept dynamic oklch CSS color declarations
      window.getComputedStyle = function (el, pseudoElt) {
        const style = originalGetComputedStyle(el, pseudoElt);
        
        // Proxy getPropertyValue
        const originalGetPropertyValue = style.getPropertyValue;
        try {
          style.getPropertyValue = function (prop) {
            const val = originalGetPropertyValue.call(this, prop);
            if (typeof val === "string" && val.includes("oklch")) {
              return "rgba(0, 0, 0, 0)";
            }
            return val;
          };
        } catch (err) {}

        return new Proxy(style, {
          get(target, prop) {
            const val = Reflect.get(target, prop);
            if (typeof val === "string" && val.includes("oklch")) {
              return "rgba(0, 0, 0, 0)";
            }
            if (typeof val === "function") {
              return val.bind(target);
            }
            return val;
          },
        }) as unknown as CSSStyleDeclaration;
      };
    } catch (e) {
      console.warn("[Invoice Vault] Error preparing styles for render:", e);
    }

    let canvas;
    try {
      canvas = await html2canvas(printContent, {
        scale: 2,
        useCORS: true,
        logging: false,
      });
    } finally {
      // Restore getComputedStyle and stylesheets immediately
      window.getComputedStyle = originalGetComputedStyle;
      disabledSheets.forEach((sheet) => {
        try {
          sheet.disabled = false;
        } catch (e) {}
      });
    }

    const imgData = canvas.toDataURL("image/jpeg", 0.95);
    const pdf = new jsPDF("p", "mm", "a4");
    const imgWidth = 210;
    const pageHeight = 297;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft >= 0) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }

    const pdfBlob = pdf.output("blob");
    const pdfFile = new File([pdfBlob], `${savedInvoice.invoiceNumber}_v${savedInvoice.version}.pdf`, {
      type: "application/pdf",
    });

    // 3. Upload to storage bucket 'invoice-vault'
    const uploadResult = await uploadDocumentFile(pdfFile.name, pdfFile);
    if (!uploadResult) {
      console.warn("Storage upload failed, creating local fallback blob URL.");
      const fallbackUrl = URL.createObjectURL(pdfBlob);
      const docRecord = await saveDocumentRecord({
        invoiceId: savedInvoice.id,
        documentName: pdfFile.name,
        documentType: "INVOICE",
        storagePath: `fallback/${pdfFile.name}`,
        publicUrl: fallbackUrl,
        fileSize: pdfFile.size,
        fileExtension: "pdf",
        version: savedInvoice.version,
        metadata: {
          invoiceNumber: savedInvoice.invoiceNumber,
          clientName: savedInvoice.lockedFields.client,
          truckNumber: savedInvoice.lockedFields.truck,
          tripId: savedInvoice.tripId,
          version: savedInvoice.version,
          isLocalFallback: true
        },
      });

      if (wasEditTab) {
        setTab("edit");
      }
      return docRecord;
    }

    // 4. Create database record in 'document_vault'
    const metadata = {
      invoiceNumber: savedInvoice.invoiceNumber,
      clientName: savedInvoice.lockedFields.client,
      truckNumber: savedInvoice.lockedFields.truck,
      tripId: savedInvoice.tripId,
      version: savedInvoice.version,
    };

    const docRecord = await saveDocumentRecord({
      invoiceId: savedInvoice.id,
      documentName: pdfFile.name,
      documentType: "INVOICE",
      storagePath: uploadResult.storagePath,
      publicUrl: uploadResult.publicUrl,
      fileSize: pdfFile.size,
      fileExtension: "pdf",
      version: savedInvoice.version,
      metadata,
    });

    // Switch back to edit tab if it was originally selected
    if (wasEditTab) {
      setTab("edit");
    }

    return docRecord;
  };

  const handleSaveAndLock = async () => {
    setLocking(true);
    setError(null);
    try {
      console.log(`[Invoice Editor] Initiating Save & Lock to Vault for trip: ${trip.id}`);
      
      // 1. Save invoice to database (creates a StoredInvoice record)
      let savedInvoice: StoredInvoice;
      if (existingInvoice) {
        savedInvoice = await saveNewVersion(trip.id, lockedFields, editableFields);
      } else {
        savedInvoice = await createInvoice(trip.id, lockedFields, editableFields);
      }
      setExistingInvoice(savedInvoice);
      onSaved();

      // 2. Generate and Upload PDF to Vault Storage
      setError("Generating and securing invoice PDF in Vault...");
      const docRecord = await generateAndUploadPDF(savedInvoice);
      console.log("[Invoice Editor] Saved & Locked successfully to Vault:", docRecord);
      
      setLocked(true);
      setError(null);
      setTimeout(() => setLocked(false), 3000);
      
      // Auto-save the template silently in the background
      if (userId) {
        await upsertUserInvoiceTemplate(userId, editableFields);
      }

      alert(`Invoice ${invoiceNumber} successfully saved, compiled, and locked in the Enterprise Vault!`);
      return true;
    } catch (err: any) {
      console.error("[Invoice Editor] Save & Lock failed:", err);
      setError("Save & Lock failed: " + (err.message || err));
      return false;
    } finally {
      setLocking(false);
    }
  };

  const handlePrint = async () => {
    setError(null);
    // Ensure all uploaded files are done processing
    if (uploadingKey) {
      setError("Please wait for branding files to finish uploading.");
      return;
    }

    // Save first to persist
    const saveSuccess = await handleSave();
    if (!saveSuccess) return;

    // Switch to preview tab briefly if not already there, to ensure printContent renders in DOM
    const wasEditTab = tab === "edit";
    if (wasEditTab) {
      setTab("preview");
    }

    // Give a short frame delay to let React commit the tab change
    setTimeout(() => {
      const printContent = document.getElementById("invoice-print-area");
      if (!printContent) {
        setError("Invoice preview element not found. Try switching to the Preview tab.");
        if (wasEditTab) setTab("edit");
        return;
      }

      const printWindow = window.open("", "_blank", "width=900,height=700");
      if (!printWindow) {
        setError("Failed to export PDF: Popups are blocked. Please allow popups for this site.");
        if (wasEditTab) setTab("edit");
        return;
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Invoice ${invoiceNumber}</title>
          <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
          <style>
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
            @page {
              size: A4 portrait;
              margin: 0;
            }
            body {
              background: #fff;
              width: 210mm;
              margin: 0;
              padding: 0;
            }
            #invoice-print-area {
              width: 210mm !important;
              min-height: 297mm !important;
              padding: 15mm !important;
              box-sizing: border-box !important;
              position: relative !important;
            }
          </style>
        </head>
        <body>
          ${printContent.outerHTML}
          <script>
            (function() {
              var imgs = document.images;
              var len = imgs.length;
              var counter = 0;
              var printed = false;

              function doPrint() {
                if (printed) return;
                printed = true;
                setTimeout(function() {
                  window.print();
                }, 150);
              }

              if (len === 0) {
                doPrint();
                return;
              }

              function incrementCounter() {
                counter++;
                if (counter === len) {
                  doPrint();
                }
              }

              for (var i = 0; i < len; i++) {
                if (imgs[i].complete) {
                  incrementCounter();
                } else {
                  imgs[i].addEventListener('load', incrementCounter);
                  imgs[i].addEventListener('error', incrementCounter);
                }
              }

              // Fallback safety timeout: force print after 1.5 seconds if assets hang
              setTimeout(doPrint, 1500);
            })();
          </script>
        </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();

      // Return to original tab state
      if (wasEditTab) {
        setTimeout(() => setTab("edit"), 200);
      }
    }, 150);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 backdrop-blur-sm p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.97 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="liquid-glass-strong w-full max-w-5xl my-8 overflow-hidden"
        >
          {/* ─── Header ─── */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-white/40">
                Invoice Editor
              </div>
              <div className="font-serif-i text-2xl mt-1">{invoiceNumber}</div>
            </div>
            <div className="flex items-center gap-3">
              {/* Tab switcher */}
              <div className="liquid-glass flex rounded-full p-1 text-xs">
                <button
                  onClick={() => setTab("edit")}
                  className={`rounded-full px-4 py-1.5 transition ${tab === "edit" ? "bg-white text-black" : "text-white/70"}`}
                >
                  Edit
                </button>
                <button
                  onClick={() => setTab("preview")}
                  className={`rounded-full px-4 py-1.5 transition ${tab === "preview" ? "bg-white text-black" : "text-white/70"}`}
                >
                  Preview
                </button>
              </div>
              <button
                onClick={onClose}
                className="liquid-glass rounded-full w-8 h-8 flex items-center justify-center text-white/60 hover:text-white transition"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Error / Alert Banner */}
          {error && (
            <div className="mx-6 mt-4 p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex items-start justify-between gap-3">
              <div className="text-xs text-red-200">
                <span className="font-semibold block">⚠️ System Notification</span>
                <span className="mt-0.5 block opacity-90">{error}</span>
              </div>
              <button
                onClick={() => setError(null)}
                className="text-xs text-red-200/50 hover:text-red-200 transition"
              >
                ✕
              </button>
            </div>
          )}

          {/* ─── Content ─── */}
          {loading ? (
            <div className="flex items-center justify-center p-24 bg-[#0a0e14]">
              <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            </div>
          ) : (
            <div className="max-h-[calc(100vh-200px)] overflow-y-auto">
              {tab === "edit" ? (
                <div className="p-6 md:p-8">
                  {/* Locked billing fields */}
                  <SectionHeader
                    title="🔒 Billing Software Data — System Locked"
                    description="These fields are controlled by the billing system. To modify, return to the Active Invoices screen."
                  />
                  <div className="grid gap-4 md:grid-cols-3">
                    <LockedField label="Invoice Number" value={lockedFields.invoiceNumber} />
                    <LockedField label="Client Name" value={lockedFields.client} />
                    <LockedField label="Route" value={lockedFields.route} />
                    <LockedField label="Truck Number" value={lockedFields.truck} />
                    <LockedField label="Tonnage" value={`${lockedFields.tons} t`} />
                    <LockedField
                      label="Freight Amount"
                      value={`₹${lockedFields.freight.toLocaleString("en-IN")}`}
                    />
                    <LockedField
                      label="GST Amount (18%)"
                      value={`₹${lockedFields.gst.toLocaleString("en-IN")}`}
                    />
                    <LockedField
                      label="Total Amount"
                      value={`₹${lockedFields.total.toLocaleString("en-IN")}`}
                    />
                    <LockedField label="Payment Status" value={lockedFields.status} />
                  </div>

                  {/* Editable: Invoice Dates */}
                  <SectionHeader
                    title="✏️ Invoice Details"
                    description="You may edit these presentation fields."
                  />
                  <div className="grid gap-4 md:grid-cols-3">
                    <EditField
                      label="Invoice Date"
                      value={editableFields.invoiceDate}
                      onChange={(v) => updateField("invoiceDate", v)}
                      placeholder="YYYY-MM-DD"
                    />
                    <EditField
                      label="Due Date"
                      value={editableFields.dueDate}
                      onChange={(v) => updateField("dueDate", v)}
                      placeholder="YYYY-MM-DD"
                    />
                    <EditField
                      label="Payment Terms"
                      value={editableFields.paymentTerms}
                      onChange={(v) => updateField("paymentTerms", v)}
                      placeholder="e.g. Net 30 Days"
                    />
                  </div>

                  {/* Editable: Company Details */}
                  <SectionHeader title="🏢 Your Company Details" />
                  <div className="grid gap-4 md:grid-cols-2">
                    <EditField
                      label="Company Name"
                      value={editableFields.companyName}
                      onChange={(v) => updateField("companyName", v)}
                    />
                    <EditField
                      label="Company Address"
                      value={editableFields.companyAddress}
                      onChange={(v) => updateField("companyAddress", v)}
                    />
                    <EditField
                      label="Contact (Phone / Email)"
                      value={editableFields.companyContact}
                      onChange={(v) => updateField("companyContact", v)}
                    />
                    <EditField
                      label="GSTIN"
                      value={editableFields.companyGSTIN}
                      onChange={(v) => updateField("companyGSTIN", v)}
                    />
                    <EditField
                      label="PAN"
                      value={editableFields.companyPAN}
                      onChange={(v) => updateField("companyPAN", v)}
                    />
                    <EditField
                      label="License No"
                      value={editableFields.companyLicense}
                      onChange={(v) => updateField("companyLicense", v)}
                    />
                    <EditField
                      label="Fleet ID"
                      value={editableFields.companyFleetId}
                      onChange={(v) => updateField("companyFleetId", v)}
                    />
                  </div>

                  {/* Editable: Bill To */}
                  <SectionHeader title="📋 Bill To (Client Details)" />
                  <div className="grid gap-4 md:grid-cols-2">
                    <EditField
                      label="Company"
                      value={editableFields.billToCompany}
                      onChange={(v) => updateField("billToCompany", v)}
                      placeholder="Client company name"
                    />
                    <EditField
                      label="Contact Person"
                      value={editableFields.billToContact}
                      onChange={(v) => updateField("billToContact", v)}
                      placeholder="Name & designation"
                    />
                    <EditField
                      label="GST Number"
                      value={editableFields.billToGST}
                      onChange={(v) => updateField("billToGST", v)}
                    />
                    <EditField
                      label="PAN / Vendor"
                      value={editableFields.billToPAN}
                      onChange={(v) => updateField("billToPAN", v)}
                    />
                    <EditField
                      label="PO Number"
                      value={editableFields.billToPO}
                      onChange={(v) => updateField("billToPO", v)}
                    />
                    <EditField
                      label="Billing Address"
                      value={editableFields.billToAddress}
                      onChange={(v) => updateField("billToAddress", v)}
                    />
                    <EditField
                      label="Email"
                      value={editableFields.billToEmail}
                      onChange={(v) => updateField("billToEmail", v)}
                    />
                    <EditField
                      label="Phone"
                      value={editableFields.billToPhone}
                      onChange={(v) => updateField("billToPhone", v)}
                    />
                  </div>

                  {/* Editable: Route/Hub Details */}
                  <SectionHeader title="🗺️ Shipment Route Details" />
                  <div className="grid gap-4 md:grid-cols-2">
                    <EditField
                      label="Pickup Hub"
                      value={editableFields.pickupHub}
                      onChange={(v) => updateField("pickupHub", v)}
                    />
                    <EditField
                      label="Delivery Hub"
                      value={editableFields.deliveryHub}
                      onChange={(v) => updateField("deliveryHub", v)}
                    />
                    <EditField
                      label="Route Zone"
                      value={editableFields.routeZone}
                      onChange={(v) => updateField("routeZone", v)}
                    />
                    <EditField
                      label="Destination State"
                      value={editableFields.destState}
                      onChange={(v) => updateField("destState", v)}
                    />
                    <EditField
                      label="Branch Code"
                      value={editableFields.branchCode}
                      onChange={(v) => updateField("branchCode", v)}
                    />
                    <EditField
                      label="GPS Control"
                      value={editableFields.gpsControl}
                      onChange={(v) => updateField("gpsControl", v)}
                    />
                  </div>

                  {/* Editable: Bank Details */}
                  <SectionHeader title="🏦 Bank / Remittance Details" />
                  <div className="grid gap-4 md:grid-cols-2">
                    <EditField
                      label="Bank / Account Name"
                      value={editableFields.bankName}
                      onChange={(v) => updateField("bankName", v)}
                    />
                    <EditField
                      label="Account / IFSC"
                      value={editableFields.bankAccount}
                      onChange={(v) => updateField("bankAccount", v)}
                    />
                    <EditField
                      label="UPI ID / Node"
                      value={editableFields.bankUPI}
                      onChange={(v) => updateField("bankUPI", v)}
                    />
                    <EditField
                      label="Settlement Ref"
                      value={editableFields.settlementRef}
                      onChange={(v) => updateField("settlementRef", v)}
                    />
                  </div>

                  {/* Editable: Notes & Terms */}
                  <SectionHeader title="📝 Notes & Terms" />
                  <div className="grid gap-4">
                    <EditField
                      label="Notes"
                      value={editableFields.notes}
                      onChange={(v) => updateField("notes", v)}
                      multiline
                      placeholder="Additional notes for the invoice..."
                    />
                    <EditField
                      label="Terms & Conditions"
                      value={editableFields.termsAndConditions}
                      onChange={(v) => updateField("termsAndConditions", v)}
                      multiline
                    />
                    <div className="grid gap-4 md:grid-cols-2">
                      <EditField
                        label="Footer Text"
                        value={editableFields.footerText}
                        onChange={(v) => updateField("footerText", v)}
                      />
                      <EditField
                        label="Additional Remarks"
                        value={editableFields.remarks}
                        onChange={(v) => updateField("remarks", v)}
                      />
                    </div>
                  </div>

                  {/* Branding assets */}
                  <SectionHeader
                    title="🖼️ Brand Assets"
                    description="Upload and adjust logo, stamp, signature and watermark for the invoice (branding does not change billing data)."
                  />
                  <div className="grid gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                        Company Logo
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg,image/svg+xml"
                          onChange={(e) => handleFileUpload("logoDataUrl", e.target.files?.[0])}
                          className="text-sm"
                        />
                        <input
                          value={editableFields.logoWidth}
                          onChange={(e) => updateField("logoWidth", e.target.value)}
                          placeholder="Width px"
                          className="liquid-glass rounded-md px-3 py-2 text-sm"
                        />
                        <select
                          value={editableFields.logoPosition}
                          onChange={(e) => updateField("logoPosition", e.target.value)}
                          className="liquid-glass rounded-md px-3 py-2 text-sm"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                        <button
                          onClick={() => updateField("logoDataUrl", "")}
                          className="liquid-glass rounded px-3 py-2 text-xs"
                        >
                          Remove
                        </button>
                      </div>
                      {editableFields.logoDataUrl && (
                        <img
                          src={editableFields.logoDataUrl}
                          alt="logo"
                          style={{ maxHeight: 80, marginTop: 8 }}
                        />
                      )}
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                        Company Stamp
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg,image/svg+xml"
                          onChange={(e) => handleFileUpload("stampDataUrl", e.target.files?.[0])}
                          className="text-sm"
                        />
                        <input
                          value={editableFields.stampSize}
                          onChange={(e) => updateField("stampSize", e.target.value)}
                          placeholder="Size px"
                          className="liquid-glass rounded-md px-3 py-2 text-sm"
                        />
                        <input
                          value={editableFields.stampRotate}
                          onChange={(e) => updateField("stampRotate", e.target.value)}
                          placeholder="Rotate °"
                          className="liquid-glass rounded-md px-3 py-2 text-sm"
                        />
                        <select
                          value={editableFields.stampPosition}
                          onChange={(e) => updateField("stampPosition", e.target.value)}
                          className="liquid-glass rounded-md px-3 py-2 text-sm"
                        >
                          <option value="footer">Footer</option>
                          <option value="bottom-left">Bottom Left</option>
                          <option value="bottom-right">Bottom Right</option>
                        </select>
                        <button
                          onClick={() => updateField("stampDataUrl", "")}
                          className="liquid-glass rounded px-3 py-2 text-xs"
                        >
                          Remove
                        </button>
                      </div>
                      {editableFields.stampDataUrl && (
                        <img
                          src={editableFields.stampDataUrl}
                          alt="stamp"
                          style={{ maxHeight: 80, marginTop: 8 }}
                        />
                      )}
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                        Signature Image
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg,image/svg+xml"
                          onChange={(e) =>
                            handleFileUpload("signatureDataUrl", e.target.files?.[0])
                          }
                          className="text-sm"
                        />
                        <button
                          onClick={() => updateField("signatureDataUrl", "")}
                          className="liquid-glass rounded px-3 py-2 text-xs"
                        >
                          Remove
                        </button>
                      </div>
                      {editableFields.signatureDataUrl && (
                        <img
                          src={editableFields.signatureDataUrl}
                          alt="signature"
                          style={{ maxHeight: 60, marginTop: 8 }}
                        />
                      )}
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                        Watermark (optional)
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg,image/svg+xml"
                          onChange={(e) =>
                            handleFileUpload("watermarkDataUrl", e.target.files?.[0])
                          }
                          className="text-sm"
                        />
                        <input
                          value={editableFields.watermarkOpacity}
                          onChange={(e) => updateField("watermarkOpacity", e.target.value)}
                          placeholder="Opacity 0-1"
                          className="liquid-glass rounded-md px-3 py-2 text-sm"
                        />
                        <button
                          onClick={() => updateField("watermarkDataUrl", "")}
                          className="liquid-glass rounded px-3 py-2 text-xs"
                        >
                          Remove
                        </button>
                      </div>
                      {editableFields.watermarkDataUrl && (
                        <img
                          src={editableFields.watermarkDataUrl}
                          alt="watermark"
                          style={{
                            maxHeight: 80,
                            marginTop: 8,
                            opacity: Number(editableFields.watermarkOpacity) ?? 0.06,
                          }}
                        />
                      )}
                    </label>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => updateField("brandingTemplateName", "")}
                        className="liquid-glass rounded px-3 py-2 text-xs"
                      >
                        Clear Branding
                      </button>
                      <button
                        onClick={() => updateField("brandingTemplateName", "user-custom")}
                        className="liquid-glass rounded px-3 py-2 text-xs"
                      >
                        Set as Default Branding
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div ref={printRef} className="bg-white">
                  <InvoicePreview invoice={previewInvoice} />
                </div>
              )}
            </div>
          )}

          {/* ─── Footer Actions ─── */}
          {!loading && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.06]">
              <div className="text-[10px] text-white/30">
                {existingInvoice
                  ? `Version ${existingInvoice.version} saved • saving creates v${existingInvoice.version + 1}`
                  : "New invoice — first version"}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={onClose}
                  className="liquid-glass rounded-md px-5 py-2.5 text-xs text-white/70 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || locking}
                  className="liquid-glass rounded-md px-5 py-2.5 text-xs transition disabled:opacity-40"
                >
                  {saving ? "Saving…" : saved ? "✓ Saved" : "Save to Archive"}
                </button>
                <button
                  onClick={handlePrint}
                  disabled={saving || locking}
                  className="liquid-glass rounded-md px-5 py-2.5 text-xs transition hover:bg-white/[0.05] disabled:opacity-40"
                >
                  Print PDF
                </button>
                {ENABLE_INVOICE_VAULT && (
                  <button
                    onClick={handleSaveAndLock}
                    disabled={saving || locking}
                    className="liquid-glass-strong bg-white/90 text-black hover:bg-white rounded-md px-5 py-2.5 text-xs font-semibold transition disabled:opacity-40 flex items-center gap-1.5"
                  >
                    {locking ? "Securing in Vault..." : locked ? "✓ Saved & Locked" : "🔒 Save & Lock"}
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
