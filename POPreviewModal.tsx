import React from 'react';
import { FileText, Printer, X, Check, Pencil } from 'lucide-react';
import { PurchaseOrder } from '../types/purchaseOrder';
import { Supplier } from '../types/supplier';
import { COMPANY_CREDENTIALS } from '../data/mockData';
import { CompanyLogo } from './CompanyLogo';
import { numberToWordsINR } from '../utils/numberToWords';

export interface POGrnHistoryRow {
  id: string;
  poNumber: string;
  itemName: string;
  poQty: number;
  poRate: number;
  recvQty: number;
  recvRate: number;
  addlCharge: number;
  amount: number;
  invoiceNo: string;
  invoiceDate: string;
  grnNo: string;
  weighbridgeNo: string;
  vehicleNo: string;
  grnDate: string;
  grnWeight: string;
  note: string;
}

interface POPreviewModalProps {
  po: PurchaseOrder | null;
  suppliers: Supplier[];
  grnHistory?: POGrnHistoryRow[];
  isDraft?: boolean;
  onClose: () => void;
  onConfirmGenerate?: () => void;
  confirmLabel?: string;
  onEdit?: (po: PurchaseOrder) => void;
}

export const POPreviewModal: React.FC<POPreviewModalProps> = ({
  po,
  suppliers,
  grnHistory = [],
  isDraft = false,
  onClose,
  onConfirmGenerate,
  confirmLabel = 'Generate Purchase Order',
  onEdit,
}) => {
  if (!po) return null;

  const matchedSupplier = suppliers.find(
    (s) => s.id === po.supplierId || s.companyName === po.supplierName
  );
  const supplierAddress = po.supplierAddress || matchedSupplier?.address || '';
  const supplierPhone = po.supplierPhone || matchedSupplier?.phone || '';
  const supplierEmail = po.supplierEmail || matchedSupplier?.email || '';
  const supplierGstin = po.supplierGstin || matchedSupplier?.gstin || 'Not Recorded';

  const discountAmt = Number(po.discountAmount ?? po.discount ?? 0);
  const discountPct =
    po.discountPercent !== undefined && po.discountPercent !== null
      ? Number(po.discountPercent)
      : discountAmt > 0 && Number(po.subtotalTaxable || 0) > 0
      ? Number(((discountAmt / Number(po.subtotalTaxable)) * 100).toFixed(2))
      : 0;
  const taxScaleFactor =
    po.discountPercent !== undefined && po.discountPercent !== null
      ? Math.max(0, 1 - Number(po.discountPercent) / 100)
      : 1;

  const totalCgst = Number(
    (po.items.reduce((sum, it) => sum + Number(it.cgstAmount || 0), 0) * taxScaleFactor).toFixed(2)
  );
  const totalSgst = Number(
    (po.items.reduce((sum, it) => sum + Number(it.sgstAmount || 0), 0) * taxScaleFactor).toFixed(2)
  );
  const totalIgst = Number(
    (po.items.reduce((sum, it) => sum + Number(it.igstAmount || 0), 0) * taxScaleFactor).toFixed(2)
  );

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Top Toolbar */}
        <div className="no-print bg-slate-900 text-white px-4 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <FileText className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-black text-sm truncate">
              {isDraft ? 'Purchase Order Document Preview (Draft)' : 'Purchase Order Details:'}
            </span>
            <span className="font-mono text-emerald-300 font-bold text-xs px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30">
              {po.poNumber}
            </span>
            {!isDraft && (
              <span
                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                  po.status === 'Fully Inwarded'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : po.status === 'Partially Inwarded'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                }`}
              >
                {po.status}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {!isDraft && onEdit && po.status !== 'Cancelled' && (
              <button
                type="button"
                onClick={() => onEdit(po)}
                className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit PO</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Document Body (Printable Paper Sheet) */}
        <div className="p-4 sm:p-6 md:p-8 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex-1">
          <div className="printable-document bg-white text-slate-900 border border-slate-300 rounded-xl p-6 sm:p-8 max-w-3xl mx-auto shadow-xl space-y-5 text-xs font-sans relative overflow-hidden">
            {/* Centered Background Watermark */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 select-none overflow-hidden">
              <CompanyLogo variant="watermark" className="w-72 h-72 object-contain" />
            </div>

            {/* Company Header */}
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
              <div className="flex items-start gap-4">
                <CompanyLogo className="h-16 w-auto max-w-[140px] object-contain rounded-xl shadow-xs shrink-0" />
                <div className="space-y-0.5">
                  <h1 className="text-xl font-black text-amber-600 tracking-tight">
                    {COMPANY_CREDENTIALS.companyName}
                  </h1>
                  <p className="text-xs text-slate-700 font-semibold">
                    {COMPANY_CREDENTIALS.tagline}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Soaluk, Pursurah, Hooghly, WB - 712410
                  </p>
                  <p className="text-[11px] text-slate-600 font-mono">
                    GSTIN: <strong className="text-slate-900">19AZEPP1218L1Z5</strong> | PAN:{' '}
                    <strong className="text-slate-900">AZEPP1218L</strong>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Mobile: +91 {COMPANY_CREDENTIALS.mobile} | Email: {COMPANY_CREDENTIALS.email}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0 space-y-1">
                <span className="inline-block bg-[#0f4e56] text-white font-black text-xs px-3.5 py-1.5 rounded-lg uppercase tracking-wider shadow-xs">
                  PURCHASE ORDER
                </span>
                <div className="text-xs font-mono font-black text-slate-900 pt-1">
                  PO #: {po.poNumber}
                </div>
                <div className="text-[11px] font-mono text-slate-600">
                  PO Date: <strong>{po.poDate}</strong>
                </div>
                {!isDraft && (
                  <div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${
                        po.status === 'Fully Inwarded'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : po.status === 'Partially Inwarded'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-sky-100 text-sky-800 border-sky-300'
                      }`}
                    >
                      STATUS: {po.status}
                    </span>
                  </div>
                )}
                <div className="text-[10px] font-mono text-slate-500">
                  {po.poType} • {po.division}
                </div>
                {po.buyerOrderNo && (
                  <div className="text-[10px] font-mono text-emerald-700 font-bold">
                    Ref Order: {po.buyerOrderNo}
                  </div>
                )}
              </div>
            </div>

            {/* Supplier & Invoicing Metadata Grid */}
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="space-y-1">
                <span className="font-extrabold text-[#0f4e56] uppercase text-[10px] tracking-wider block">
                  Supplier / Vendor Details:
                </span>
                <div className="font-black text-slate-900 text-sm">{po.supplierName}</div>
                {supplierAddress && (
                  <div className="text-[11px] text-slate-600 leading-snug">{supplierAddress}</div>
                )}
                <div className="text-[11px] text-slate-700 font-mono">
                  GSTIN: <strong>{supplierGstin}</strong>
                </div>
                {(supplierPhone || supplierEmail) && (
                  <div className="text-[11px] text-slate-600">
                    Contact: <strong>{supplierPhone || '—'}</strong>
                    {supplierEmail ? ` • ${supplierEmail}` : ''}
                  </div>
                )}
                <div className="text-[11px] text-slate-600">
                  Supplier Ref: <strong>{po.supplierRef || 'NA'}</strong>
                </div>
              </div>

              <div className="space-y-1 sm:text-right">
                <span className="font-extrabold text-[#0f4e56] uppercase text-[10px] tracking-wider block">
                  Invoicing, Dispatch &amp; Terms:
                </span>
                <div className="text-[11px] text-slate-700">
                  Invoice To: <strong>{po.invoiceTo}</strong>
                </div>
                <div className="text-[11px] text-slate-700">
                  Despatch To: <strong>{po.dispatchTo}</strong> ({po.forFactory})
                </div>
                <div className="text-[11px] text-slate-700">
                  Mode / Terms of Payment:{' '}
                  <strong className="text-[#0f4e56]">{po.paymentTerms || 'Standard'}</strong>
                </div>
                <div className="text-[11px] text-slate-600">
                  Group: <strong>{po.groupName}</strong>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="relative z-10 border border-slate-300 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-900 text-white font-bold text-[10px] uppercase">
                  <tr>
                    <th className="p-2 text-center w-8">#</th>
                    <th className="p-2 min-w-[165px]">Description of Goods &amp; SKU</th>
                    <th className="p-2 text-center">HSN</th>
                    <th className="p-2 text-center whitespace-nowrap">Ordered Qty</th>
                    <th className="p-2 text-center whitespace-nowrap">Inwarded Qty</th>
                    <th className="p-2 text-center whitespace-nowrap">Balance Qty</th>
                    <th className="p-2 text-right whitespace-nowrap">Rate (₹)</th>
                    <th className="p-2 text-center whitespace-nowrap">Disc (%)</th>
                    <th className="p-2 text-right whitespace-nowrap">Taxable (₹)</th>
                    <th className="p-2 text-center whitespace-nowrap">GST Breakdown</th>
                    <th className="p-2 text-right whitespace-nowrap">Total with Tax (₹)</th>
                    <th className="p-2 text-center whitespace-nowrap">Due Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[11px]">
                  {po.items.map((it, idx) => {
                    const isIgst = Number(it.igstAmount || 0) > 0 || it.taxSubType === 'IGST';
                    const halfRate = Number(it.taxRatePercent || 0) / 2;
                    const inwarded = Number(it.inwardedQty || 0);
                    const balance = Math.max(0, Number(it.quantity || 0) - inwarded);
                    return (
                      <tr key={it.id || idx}>
                        <td className="p-2 text-center font-mono text-slate-500 font-bold">
                          {idx + 1}
                        </td>
                        <td className="p-2">
                          <div className="font-bold text-slate-900">{it.description}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            SKU: {it.itemCode}
                          </div>
                          {it.allocations && it.allocations.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {it.allocations.map((al, ai) => (
                                <span
                                  key={ai}
                                  className="text-[9px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200 font-semibold"
                                >
                                  Alloc: {al.buyerName} ({al.quantity})
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="p-2 text-center font-mono">{it.hsnCode}</td>
                        <td className="p-2 text-center font-bold text-slate-900 whitespace-nowrap">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-emerald-700 whitespace-nowrap">
                          {inwarded} {it.unit}
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-amber-700 whitespace-nowrap">
                          {balance} {it.unit}
                        </td>
                        <td className="p-2 text-right font-mono whitespace-nowrap">
                          ₹{it.unitRate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono whitespace-nowrap">
                          {Number(it.discountPercent || 0) > 0 ? (
                            <div>
                              <span className="font-bold text-rose-700">{Number(it.discountPercent)}%</span>
                              <div className="text-[9px] text-rose-600">
                                -₹{Number(it.discountAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">0%</span>
                          )}
                        </td>
                        <td className="p-2 text-right font-mono whitespace-nowrap">
                          ₹{it.totalTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono text-[10px]">
                          {isIgst ? (
                            <span>
                              IGST {it.taxRatePercent}% (₹
                              {Number(it.igstAmount || 0).toLocaleString('en-IN', {
                                minimumFractionDigits: 2,
                              })}
                              )
                            </span>
                          ) : (
                            <span>
                              CGST {halfRate}% + SGST {halfRate}% (₹
                              {(Number(it.cgstAmount || 0) + Number(it.sgstAmount || 0)).toLocaleString(
                                'en-IN',
                                { minimumFractionDigits: 2 }
                              )}
                              )
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          ₹{it.totalWithTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono text-slate-600 whitespace-nowrap">
                          {it.dueOn || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals & Remarks */}
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
                  <span className="font-bold text-slate-700 uppercase text-[10px] block">
                    Mode / Terms of Payment &amp; Delivery:
                  </span>
                  <div className="text-[11px] text-slate-700">
                    Payment Terms: <strong>{po.paymentTerms || '10 Days from LR Date'}</strong>
                  </div>
                  {po.dispatchThrough && (
                    <div className="text-[11px] text-slate-600">
                      Despatch Mode: <strong>{po.dispatchThrough}</strong>
                    </div>
                  )}
                  {po.deliveryTerms && (
                    <div className="text-[11px] text-slate-600">
                      Delivery Terms: <strong>{po.deliveryTerms}</strong>
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-slate-700 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                  <strong className="block text-[10px] uppercase text-amber-800 mb-0.5">
                    Remarks / Dispatch Instructions:
                  </strong>
                  <span>
                    {po.remarks || 'Please mention our corresponding P.O. no in challan/invoice.'}
                  </span>
                </div>
              </div>

              {/* Totals Box */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5 font-mono text-right">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal Taxable:</span>
                  <strong>
                    ₹{po.subtotalTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </strong>
                </div>

                {totalCgst > 0 && (
                  <div className="flex justify-between text-slate-600 text-[11px]">
                    <span>Input CGST:</span>
                    <span>+₹{totalCgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {totalSgst > 0 && (
                  <div className="flex justify-between text-slate-600 text-[11px]">
                    <span>Input SGST:</span>
                    <span>+₹{totalSgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {totalIgst > 0 && (
                  <div className="flex justify-between text-slate-600 text-[11px]">
                    <span>Input IGST:</span>
                    <span>+₹{totalIgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}

                <div className="flex justify-between text-teal-700">
                  <span>Total Input GST:</span>
                  <strong>
                    +₹{po.totalTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </strong>
                </div>

                {po.accessoriesCartage > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Accessories Cartage:</span>
                    <strong>
                      +₹{po.accessoriesCartage.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                )}

                {po.accessoriesOthersAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Other Charges{po.accessoriesOthersFor ? ` (${po.accessoriesOthersFor})` : ''}:
                    </span>
                    <strong>
                      +₹
                      {po.accessoriesOthersAmount.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  </div>
                )}

                {(discountAmt > 0 || discountPct > 0) && (
                  <div className="flex justify-between text-rose-600">
                    <span>{discountPct > 0 ? `Discount (${discountPct}%):` : 'Discount:'}</span>
                    <strong>
                      -₹{discountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                )}

                <div className="pt-2 border-t-2 border-slate-800 flex justify-between text-sm font-black text-slate-900">
                  <span>Grand Total (₹):</span>
                  <span>
                    ₹{po.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 font-sans italic text-right mt-1">
                  ({numberToWordsINR(po.grandTotal)})
                </div>
              </div>
            </div>

            {/* Inwarding GRN History Audit Trail (if inwarded) */}
            {grnHistory.length > 0 && (
              <div className="relative z-10 space-y-2 pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#008744] uppercase text-[10px] tracking-wider block">
                    Goods Receipt Note (GRN) Inward History
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {grnHistory.length} Inward Consignment(s) Recorded
                  </span>
                </div>
                <div className="border border-slate-300 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-[#008744] text-white font-bold text-[9px] uppercase tracking-wider">
                      <tr>
                        <th className="p-2 text-center">GRN No.</th>
                        <th className="p-2">Item Description</th>
                        <th className="p-2 text-center">PO Qty</th>
                        <th className="p-2 text-center">Recv Qty</th>
                        <th className="p-2 text-right">Recv Rate</th>
                        <th className="p-2 text-right">Amount (₹)</th>
                        <th className="p-2 text-center">Supplier Challan</th>
                        <th className="p-2 text-center">GRN Date</th>
                        <th className="p-2 text-center">Vehicle No</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-[10px] font-mono">
                      {grnHistory.map((h, i) => (
                        <tr key={h.id || i} className="hover:bg-slate-50">
                          <td className="p-2 text-center font-bold text-emerald-800">{h.grnNo}</td>
                          <td className="p-2 font-sans font-semibold text-slate-800">
                            {h.itemName}
                          </td>
                          <td className="p-2 text-center">{h.poQty}</td>
                          <td className="p-2 text-center font-bold text-emerald-700">
                            {h.recvQty}
                          </td>
                          <td className="p-2 text-right">
                            ₹{Number(h.recvRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2 text-right font-bold text-slate-900">
                            ₹{Number(h.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2 text-center text-slate-600">{h.invoiceNo}</td>
                          <td className="p-2 text-center text-slate-600">{h.grnDate}</td>
                          <td className="p-2 text-center font-bold text-slate-700 uppercase">
                            {h.vehicleNo}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Authorized Signatory Block */}
            <div className="relative z-10 pt-8 flex justify-between items-end border-t border-slate-200">
              <div className="text-[10px] text-slate-500 space-y-0.5">
                <div>This is a computer-generated Purchase Order by Sun Light Electric.</div>
                <div>
                  Prepared By: <strong className="text-slate-700">{po.createdBy || 'Haradhan Patra'}</strong>
                </div>
              </div>
              <div className="text-right space-y-12">
                <span className="font-bold text-slate-700 block">For Sun Light Electric</span>
                <span className="border-t border-slate-800 pt-1 font-bold text-slate-900 block text-[11px]">
                  Authorized Signatory
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="no-print bg-slate-50 dark:bg-slate-900 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isDraft
              ? 'Draft preview only — not yet saved to Purchase Order register.'
              : `Status: ${po.status} • Prepared by ${po.createdBy}`}
          </span>
          <div className="flex items-center gap-2.5 ml-auto">
            {!isDraft && onEdit && po.status !== 'Cancelled' && (
              <button
                type="button"
                onClick={() => onEdit(po)}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit PO</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Download PDF</span>
            </button>
            {isDraft && onConfirmGenerate && (
              <button
                type="button"
                onClick={onConfirmGenerate}
                className="px-4 py-2 bg-[#0f4e56] hover:bg-[#005963] text-white font-black text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{confirmLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl cursor-pointer transition-colors"
            >
              {isDraft ? 'Close Preview' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PODetailsModal = POPreviewModal;
