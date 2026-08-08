import type { StoredInvoice } from "@/lib/invoice-store";

interface InvoicePreviewProps {
  invoice: StoredInvoice;
}

export function InvoicePreview({ invoice }: InvoicePreviewProps) {
  const l = invoice.lockedFields;
  const e = invoice.editableFields;

  const formatINR = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
  const formatDate = (d: string) => {
    if (!d) return "—";
    const dt = new Date(d);
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  };

  const statusColor =
    l.status === "PAID"
      ? { bg: "#e8f5e9", color: "#2e7d32", border: "#66bb6a" }
      : l.status === "OVERDUE"
        ? { bg: "#ffebee", color: "#c62828", border: "#ef5350" }
        : { bg: "#fff8e1", color: "#f57f17", border: "#ffca28" };

  return (
    <div
      id="invoice-print-area"
      style={{
        fontFamily: "'Barlow', 'Segoe UI', sans-serif",
        fontSize: "12px",
        color: "#1a1a2e",
        background: "#fff",
        padding: "36px 40px",
        position: "relative",
        maxWidth: "900px",
        margin: "0 auto",
        lineHeight: 1.55,
      }}
    >
      {/* Watermark (behind content) */}
      {e.watermarkDataUrl && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            pointerEvents: "none",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            opacity: Math.max(0.08, Number(e.watermarkOpacity) || 0.12),
            zIndex: 0,
          }}
        >
          <img
            src={e.watermarkDataUrl}
            alt="watermark"
            style={{
              maxWidth: "65%",
              maxHeight: "65%",
              objectFit: "contain",
              filter: "grayscale(40%)",
            }}
          />
        </div>
      )}

      {/* Foreground Content */}
      <div style={{ position: "relative", zIndex: 1 }}>
        {/* ─── Header ─── */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: 20,
          }}
        >
          <div>
            {/* Logo placement */}
            {e.logoDataUrl ? (
              <div style={{ textAlign: e.logoPosition as any }}>
                <img
                  src={e.logoDataUrl}
                  alt="logo"
                  style={{ height: Number(e.logoWidth) || 140, objectFit: "contain" }}
                />
              </div>
            ) : (
              <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.5px" }}>
                <span style={{ color: "#1a1a2e" }}>NEXUS</span>
                <span style={{ color: "#2e7d32" }}>FLEET</span>
                <span style={{ color: "#1a1a2e" }}> LOGISTICS</span>
              </div>
            )}
            <div style={{ fontSize: 11, color: "#666", marginTop: 2 }}>
              Fleet Operations & Freight Management
            </div>
            <div style={{ fontSize: 11, marginTop: 10, lineHeight: 1.7 }}>
              <strong>{e.companyName}</strong>
              <br />
              {e.companyAddress}
              <br />
              {e.companyContact}
              <br />
              <span style={{ fontSize: 10, color: "#555" }}>
                GSTIN: {e.companyGSTIN} • PAN: {e.companyPAN} • {e.companyLicense}
              </span>
              <br />
              <span style={{ fontSize: 10, color: "#555" }}>Fleet ID: {e.companyFleetId}</span>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div
              style={{ fontSize: 28, fontWeight: 800, color: "#1a237e", letterSpacing: "-0.5px" }}
            >
              FREIGHT INVOICE
            </div>
            <div
              style={{
                display: "inline-block",
                marginTop: 8,
                padding: "4px 16px",
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.5px",
                background: statusColor.bg,
                color: statusColor.color,
                border: `2px solid ${statusColor.border}`,
              }}
            >
              {l.status} ARCHIVE
            </div>
            <table style={{ marginTop: 12, fontSize: 11, textAlign: "right", marginLeft: "auto" }}>
              <tbody>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>Invoice Number:</td>
                  <td style={{ fontWeight: 600 }}>{l.invoiceNumber}</td>
                </tr>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>Invoice Date:</td>
                  <td style={{ fontWeight: 600 }}>{formatDate(e.invoiceDate)}</td>
                </tr>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>Due Date:</td>
                  <td style={{ fontWeight: 600 }}>{formatDate(e.dueDate)}</td>
                </tr>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>Payment Terms:</td>
                  <td style={{ fontWeight: 600 }}>{e.paymentTerms}</td>
                </tr>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>Currency / System:</td>
                  <td style={{ fontWeight: 600 }}>INR (₹) / ERP-v4</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ─── Bill To + Shipment Route ─── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
          <div style={{ border: "1px solid #e0e0e0", borderRadius: 6, padding: 16 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#1a237e",
                marginBottom: 8,
                borderBottom: "2px solid #1a237e",
                paddingBottom: 4,
              }}
            >
              BILL TO (CLIENT LEDGER)
            </div>
            <table style={{ fontSize: 11, lineHeight: 1.8 }}>
              <tbody>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12, whiteSpace: "nowrap" }}>
                    Company:
                  </td>
                  <td style={{ fontWeight: 500 }}>{e.billToCompany || l.client}</td>
                </tr>
                {e.billToContact && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Contact:</td>
                    <td>{e.billToContact}</td>
                  </tr>
                )}
                {e.billToGST && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>GST Number:</td>
                    <td>{e.billToGST}</td>
                  </tr>
                )}
                {e.billToPAN && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>PAN / Vendor:</td>
                    <td>{e.billToPAN}</td>
                  </tr>
                )}
                {e.billToPO && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>PO Number:</td>
                    <td>{e.billToPO}</td>
                  </tr>
                )}
                {e.billToAddress && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Billing Addr:</td>
                    <td>{e.billToAddress}</td>
                  </tr>
                )}
                {e.billToEmail && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Email / Ph:</td>
                    <td>
                      {e.billToEmail}
                      {e.billToPhone ? ` | ${e.billToPhone}` : ""}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ border: "1px solid #e0e0e0", borderRadius: 6, padding: 16 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#1a237e",
                marginBottom: 8,
                borderBottom: "2px solid #1a237e",
                paddingBottom: 4,
              }}
            >
              SHIPMENT ROUTE & HUB CONTROLS
            </div>
            <table style={{ fontSize: 11, lineHeight: 1.8 }}>
              <tbody>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12, whiteSpace: "nowrap" }}>
                    Route Name:
                  </td>
                  <td style={{ fontWeight: 500 }}>{l.route}</td>
                </tr>
                {e.pickupHub && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Pickup Hub:</td>
                    <td>{e.pickupHub}</td>
                  </tr>
                )}
                {e.deliveryHub && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Delivery Hub:</td>
                    <td>{e.deliveryHub}</td>
                  </tr>
                )}
                {e.routeZone && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Route Zone:</td>
                    <td>{e.routeZone}</td>
                  </tr>
                )}
                {e.destState && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Dest State:</td>
                    <td>{e.destState}</td>
                  </tr>
                )}
                {e.branchCode && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Branch Code:</td>
                    <td>{e.branchCode}</td>
                  </tr>
                )}
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>GPS Control:</td>
                  <td>{e.gpsControl}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ─── Freight Line Items ─── */}
        <div style={{ marginBottom: 20 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "#1a237e",
              marginBottom: 8,
              borderLeft: "4px solid #2e7d32",
              paddingLeft: 10,
            }}
          >
            FREIGHT MANIFEST LINE ITEMS
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr style={{ background: "#1a237e", color: "#fff" }}>
                <th style={{ padding: "8px 10px", textAlign: "left" }}>SR</th>
                <th style={{ padding: "8px 10px", textAlign: "left" }}>DESCRIPTION</th>
                <th style={{ padding: "8px 10px", textAlign: "left" }}>TRUCK NO</th>
                <th style={{ padding: "8px 10px", textAlign: "left" }}>ROUTE</th>
                <th style={{ padding: "8px 10px", textAlign: "right" }}>QTY/TONS</th>
                <th style={{ padding: "8px 10px", textAlign: "right" }}>BASE FREIGHT</th>
                <th style={{ padding: "8px 10px", textAlign: "right" }}>GST%</th>
                <th style={{ padding: "8px 10px", textAlign: "right" }}>TOTAL AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: "1px solid #e0e0e0" }}>
                <td style={{ padding: "12px 10px", fontWeight: 600 }}>01</td>
                <td style={{ padding: "12px 10px" }}>Freight Shipment</td>
                <td style={{ padding: "12px 10px", fontFamily: "monospace" }}>{l.truck}</td>
                <td style={{ padding: "12px 10px" }}>{l.route}</td>
                <td style={{ padding: "12px 10px", textAlign: "right" }}>{l.tons.toFixed(2)}</td>
                <td style={{ padding: "12px 10px", textAlign: "right" }}>{formatINR(l.freight)}</td>
                <td style={{ padding: "12px 10px", textAlign: "right" }}>18%</td>
                <td style={{ padding: "12px 10px", textAlign: "right", fontWeight: 600 }}>
                  {formatINR(l.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ─── Bank Info + Totals ─── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
          <div style={{ border: "1px solid #e0e0e0", borderRadius: 6, padding: 16 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#1a237e",
                marginBottom: 8,
                borderBottom: "2px solid #1a237e",
                paddingBottom: 4,
              }}
            >
              REMITTANCE & BANK INFORMATION
            </div>
            <table style={{ fontSize: 11, lineHeight: 1.8 }}>
              <tbody>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12, whiteSpace: "nowrap" }}>
                    Bank / Account Name:
                  </td>
                  <td style={{ fontWeight: 500 }}>{e.bankName}</td>
                </tr>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>Account / IFSC:</td>
                  <td>{e.bankAccount}</td>
                </tr>
                <tr>
                  <td style={{ color: "#888", paddingRight: 12 }}>UPI ID / Node:</td>
                  <td>{e.bankUPI}</td>
                </tr>
                {e.settlementRef && (
                  <tr>
                    <td style={{ color: "#888", paddingRight: 12 }}>Settlement Ref:</td>
                    <td style={{ color: "#2e7d32" }}>{e.settlementRef}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div>
            <table style={{ width: "100%", fontSize: 11, lineHeight: 2 }}>
              <tbody>
                <tr>
                  <td style={{ textAlign: "right", color: "#555" }}>Base Freight Charges:</td>
                  <td style={{ textAlign: "right", fontWeight: 500, paddingLeft: 20, width: 130 }}>
                    {formatINR(l.freight)}
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "right", color: "#555" }}>
                    Integrated GST (IGST @ 18%):
                  </td>
                  <td style={{ textAlign: "right", fontWeight: 500, paddingLeft: 20 }}>
                    {formatINR(l.gst)}
                  </td>
                </tr>
                <tr style={{ borderTop: "2px solid #1a237e" }}>
                  <td
                    style={{ textAlign: "right", fontWeight: 700, color: "#1a237e", paddingTop: 8 }}
                  >
                    Gross Total Invoice Value:
                  </td>
                  <td
                    style={{
                      textAlign: "right",
                      fontWeight: 700,
                      color: "#1a237e",
                      paddingTop: 8,
                      paddingLeft: 20,
                    }}
                  >
                    {formatINR(l.total)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ─── Notes / Remarks ─── */}
        {(e.notes || e.remarks) && (
          <div style={{ marginBottom: 16, padding: 12, background: "#f5f5f5", borderRadius: 6 }}>
            {e.notes && (
              <div style={{ fontSize: 11, marginBottom: 4 }}>
                <strong>Notes:</strong> {e.notes}
              </div>
            )}
            {e.remarks && (
              <div style={{ fontSize: 11 }}>
                <strong>Remarks:</strong> {e.remarks}
              </div>
            )}
          </div>
        )}

        {/* ─── Terms & Conditions ─── */}
        {e.termsAndConditions && (
          <div
            style={{
              marginBottom: 16,
              fontSize: 10,
              color: "#666",
              borderTop: "1px solid #e0e0e0",
              paddingTop: 12,
            }}
          >
            <strong style={{ color: "#c62828" }}>GST Declaration & Compliance Mandate:</strong>{" "}
            {e.termsAndConditions}
          </div>
        )}

        {/* ─── Footer ─── */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid #e0e0e0",
            paddingTop: 10,
            fontSize: 10,
            color: "#999",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span>{e.footerText}</span>
            {/* Stamp when placed in footer */}
            {e.stampDataUrl && e.stampPosition === "footer" && (
              <img
                src={e.stampDataUrl}
                alt="stamp"
                style={{
                  height: Number(e.stampSize) || 120,
                  transform: `rotate(${Number(e.stampRotate) || 0}deg)`,
                  objectFit: "contain",
                }}
              />
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {/* Signature Block */}
            {e.signatureDataUrl && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 4,
                  marginRight: 8,
                }}
              >
                <img
                  src={e.signatureDataUrl}
                  alt="signature"
                  style={{
                    height: 44,
                    minWidth: 80,
                    maxWidth: 120,
                    objectFit: "contain",
                    flexShrink: 0,
                  }}
                />
                <div
                  style={{
                    fontSize: 8,
                    color: "#777",
                    borderTop: "1.5px dashed #bbb",
                    paddingTop: 3,
                    width: 100,
                    textAlign: "center",
                  }}
                >
                  Authorized Signatory
                </div>
              </div>
            )}
            <span>
              Version {invoice.version} • Generated {formatDate(invoice.createdAt)}
            </span>
          </div>
        </div>
      </div>

      {/* Absolute-position stamps (bottom-left / bottom-right) */}
      {e.stampDataUrl && e.stampPosition && e.stampPosition !== "footer" && (
        <img
          src={e.stampDataUrl}
          alt="stamp-abs"
          style={{
            position: "absolute",
            bottom: 20,
            left: e.stampPosition === "bottom-left" ? 20 : "auto",
            right: e.stampPosition === "bottom-right" ? 20 : "auto",
            height: Number(e.stampSize) || 120,
            transform: `rotate(${Number(e.stampRotate) || 0}deg)`,
            opacity: 0.95,
            zIndex: 2,
          }}
        />
      )}
    </div>
  );
}
