import { supabase } from "@/integrations/supabase/client";
import { EditableFields } from "@/lib/invoice-store";

export async function getUserInvoiceTemplate(userId: string) {
  try {
    const { data, error } = await (supabase as any)
      .from("user_invoice_templates")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("[Invoice Template Service] Error fetching template:", error);
      return null;
    }
    return data;
  } catch (err) {
    console.error("[Invoice Template Service] Exception fetching template:", err);
    return null;
  }
}

export async function upsertUserInvoiceTemplate(
  userId: string,
  fields: EditableFields,
): Promise<boolean> {
  try {
    const payload = {
      user_id: userId,
      company_name: fields.companyName,
      company_address: fields.companyAddress,
      contact_info: fields.companyContact,
      gstin: fields.companyGSTIN,
      pan: fields.companyPAN,
      license_no: fields.companyLicense,
      bank_account_name: fields.bankName,
      account_ifsc: fields.bankIFSC || fields.bankAccount,
      upi_id_node: fields.bankUPI,
      logo_url: fields.logoDataUrl,
      stamp_url: fields.stampDataUrl,
      signature_url: fields.signatureDataUrl,
      watermark_url: fields.watermarkDataUrl,
    };

    const { error } = await (supabase as any)
      .from("user_invoice_templates")
      .upsert(payload, { onConflict: "user_id" });

    if (error) {
      console.error("[Invoice Template Service] Error upserting template:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[Invoice Template Service] Exception upserting template:", err);
    return false;
  }
}
