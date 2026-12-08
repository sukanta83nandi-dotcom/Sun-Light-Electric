import { AuditLogEntry, Customer, FieldChange } from '../types';
import { Supplier } from '../types/supplier';
import { PurchaseOrder } from '../types/purchaseOrder';

export const DEFAULT_AUDIT_USER = 'Haradhan Patra';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats a Date object as "DD MMM YYYY, hh:mm A" (e.g., "14 Nov 2026, 09:54 PM").
 */
export const formatAuditTimestamp = (date: Date = new Date()): string => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS_SHORT[date.getMonth()];
  const year = date.getFullYear();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const hourStr = String(hours).padStart(2, '0');
  return `${day} ${month} ${year}, ${hourStr}:${minutes} ${ampm}`;
};

/**
 * Creates a standardized AuditLogEntry.
 */
export const createAuditEntry = (
  action: AuditLogEntry['action'],
  performedBy: string = DEFAULT_AUDIT_USER,
  changes?: FieldChange[],
  date: Date = new Date()
): AuditLogEntry => ({
  id: `AUD-${date.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
  action,
  timestamp: formatAuditTimestamp(date),
  isoTimestamp: date.toISOString(),
  performedBy: performedBy || DEFAULT_AUDIT_USER,
  ...(changes && changes.length > 0 ? { changes } : {}),
});

/**
 * Ensures any legacy / pre-loaded record has at least a baseline CREATED entry.
 */
export const ensureInitialAuditHistory = (
  history?: AuditLogEntry[],
  performedBy: string = DEFAULT_AUDIT_USER
): AuditLogEntry[] => {
  if (history && history.length > 0) return history;
  return [createAuditEntry('CREATED', performedBy)];
};

const norm = (val: unknown): string => {
  if (val === undefined || val === null) return '';
  return String(val).trim();
};

const displayVal = (val: string): string => (val === '' ? '—' : val);

/**
 * Compares two Customer records and returns exact field-by-field changes.
 */
export const diffCustomerFields = (oldCust: Customer, newCust: Customer): FieldChange[] => {
  const changes: FieldChange[] = [];

  const compare = (label: string, prev: unknown, next: unknown) => {
    const p = norm(prev);
    const n = norm(next);
    if (p !== n) {
      changes.push({
        field: label,
        oldValue: displayVal(p),
        newValue: displayVal(n),
      });
    }
  };

  compare('Customer Name', oldCust.name, newCust.name);
  compare('Contact Person', oldCust.contactPerson, newCust.contactPerson);
  compare('Client Code', oldCust.code, newCust.code);
  compare('Type', oldCust.category, newCust.category);
  compare(
    'Status',
    oldCust.status === 'inactive' ? 'Inactive' : 'Active',
    newCust.status === 'inactive' ? 'Inactive' : 'Active'
  );
  compare('Phone / Mobile', oldCust.phone, newCust.phone);
  compare('Email', oldCust.email, newCust.email);
  compare('SPOC Email ID', oldCust.spocEmail, newCust.spocEmail);
  compare('Finance Email ID', oldCust.financeEmail, newCust.financeEmail);
  compare(
    'Site Survey / Inspection',
    oldCust.siteSurveyRequired || 'Required',
    newCust.siteSurveyRequired || 'Required'
  );
  compare('Last Invoice Dt.', oldCust.lastInvoiceDate, newCust.lastInvoiceDate);
  compare('Address', oldCust.address, newCust.address);
  compare('City', oldCust.city, newCust.city);
  compare('District', oldCust.district, newCust.district);
  compare('State', oldCust.state, newCust.state);
  compare('State Code', oldCust.stateCode, newCust.stateCode);
  compare('PIN Code', oldCust.pinCode || oldCust.pincode, newCust.pinCode || newCust.pincode);
  compare('Installation Site Coordinates / Landmark', oldCust.siteCoordinates, newCust.siteCoordinates);
  compare('Location', oldCust.locationType, newCust.locationType);
  compare('Currency', oldCust.currency || 'Rs.', newCust.currency || 'Rs.');
  compare('Credit Period (Days)', oldCust.creditPeriodDays ?? '0', newCust.creditPeriodDays ?? '0');
  compare(
    'Credit Limit',
    oldCust.creditLimit !== undefined ? `₹${Number(oldCust.creditLimit).toLocaleString('en-IN')}` : '',
    newCust.creditLimit !== undefined ? `₹${Number(newCust.creditLimit).toLocaleString('en-IN')}` : ''
  );
  compare(
    'Opening Balance',
    oldCust.openingBalance !== undefined ? `₹${Number(oldCust.openingBalance).toLocaleString('en-IN')}` : '',
    newCust.openingBalance !== undefined ? `₹${Number(newCust.openingBalance).toLocaleString('en-IN')}` : ''
  );
  compare('Terms of Payment', oldCust.termsOfPayment || 'Advance', newCust.termsOfPayment || 'Advance');
  compare(
    'Dispatch Through',
    oldCust.dispatchThrough || 'Company Vehicle',
    newCust.dispatchThrough || 'Company Vehicle'
  );
  compare(
    'Terms of Delivery',
    oldCust.termsOfDelivery || 'Site Delivery',
    newCust.termsOfDelivery || 'Site Delivery'
  );
  compare('TDS', oldCust.tds || 'No', newCust.tds || 'No');
  compare(
    'GST No Reqd',
    oldCust.gstNoRequired || (oldCust.gstin ? 'Yes' : 'No'),
    newCust.gstNoRequired || (newCust.gstin ? 'Yes' : 'No')
  );
  compare('GSTIN', oldCust.gstin, newCust.gstin);
  compare('PAN Number', oldCust.panNumber, newCust.panNumber);

  const getCustomerDocItems = (cust: Customer): Array<{ key: string; label: string }> => {
    if (cust.supportingDocuments && cust.supportingDocuments.length > 0) {
      return cust.supportingDocuments.map((d) => ({
        key: `${d.docType}::${d.fileName}`,
        label: `${d.docType} (${d.fileName})`,
      }));
    }
    return (cust.documents || []).map((d) => ({
      key: `${d.category}::${d.name}`,
      label: `${d.category} (${d.name})`,
    }));
  };

  const oldDocs = getCustomerDocItems(oldCust);
  const newDocs = getCustomerDocItems(newCust);

  const oldCounts = new Map<string, number>();
  oldDocs.forEach((d) => oldCounts.set(d.key, (oldCounts.get(d.key) || 0) + 1));
  const newCounts = new Map<string, number>();
  newDocs.forEach((d) => newCounts.set(d.key, (newCounts.get(d.key) || 0) + 1));

  const addedLabels: string[] = [];
  newDocs.forEach((d) => {
    const prev = oldCounts.get(d.key) || 0;
    if (prev > 0) {
      oldCounts.set(d.key, prev - 1);
    } else {
      addedLabels.push(d.label);
    }
  });

  const removedLabels: string[] = [];
  oldDocs.forEach((d) => {
    const next = newCounts.get(d.key) || 0;
    if (next > 0) {
      newCounts.set(d.key, next - 1);
    } else {
      removedLabels.push(d.label);
    }
  });

  if (addedLabels.length > 0) {
    changes.push({
      field: 'Attached Supporting Documents',
      oldValue: `${oldDocs.length} File${oldDocs.length === 1 ? '' : 's'}`,
      newValue: addedLabels.join(', '),
    });
  }
  if (removedLabels.length > 0) {
    changes.push({
      field: 'Removed Supporting Documents',
      oldValue: removedLabels.join(', '),
      newValue: `${newDocs.length} File${newDocs.length === 1 ? '' : 's'} remaining`,
    });
  }

  return changes;
};

/**
 * Compares two Supplier records and returns exact field-by-field changes.
 */
export const diffSupplierFields = (oldSup: Supplier, newSup: Supplier): FieldChange[] => {
  const changes: FieldChange[] = [];

  const compare = (label: string, prev: unknown, next: unknown) => {
    const p = norm(prev);
    const n = norm(next);
    if (p !== n) {
      changes.push({
        field: label,
        oldValue: displayVal(p),
        newValue: displayVal(n),
      });
    }
  };

  compare('Supplier Code', oldSup.supplierCode, newSup.supplierCode);
  compare('Company Name', oldSup.companyName, newSup.companyName);
  compare('Contact Person', oldSup.contactPerson, newSup.contactPerson);
  compare(
    'Status',
    oldSup.status === 'inactive' ? 'Inactive' : 'Active',
    newSup.status === 'inactive' ? 'Inactive' : 'Active'
  );
  compare('Phone / Mobile', oldSup.phone, newSup.phone);
  compare('Email Address', oldSup.email, newSup.email);
  compare('Category Supplied', oldSup.categorySupplied, newSup.categorySupplied);
  compare('Address', oldSup.address, newSup.address);
  compare('State', oldSup.state, newSup.state);
  compare('GSTIN', oldSup.gstin, newSup.gstin);
  compare(
    'Payment Terms (Days)',
    oldSup.paymentTermsDays ?? 30,
    newSup.paymentTermsDays ?? 30
  );
  compare('Bank Name', oldSup.bankDetails?.bankName, newSup.bankDetails?.bankName);
  compare('Bank Account No', oldSup.bankDetails?.accountNo, newSup.bankDetails?.accountNo);
  compare('Bank IFSC Code', oldSup.bankDetails?.ifscCode, newSup.bankDetails?.ifscCode);

  const oldBal = Number(oldSup.balancePayable) || 0;
  const newBal = Number(newSup.balancePayable) || 0;
  if (oldBal !== newBal) {
    changes.push({
      field: 'Balance Payable',
      oldValue: `₹${oldBal.toLocaleString('en-IN')}`,
      newValue: `₹${newBal.toLocaleString('en-IN')}`,
    });
  }

  const getSupplierDocItems = (sup: Supplier): Array<{ key: string; label: string }> => {
    if (sup.supportingDocuments && sup.supportingDocuments.length > 0) {
      return sup.supportingDocuments.map((d) => ({
        key: `${d.docType}::${d.fileName}`,
        label: `${d.docType} (${d.fileName})`,
      }));
    }
    return (sup.documents || []).map((d) => {
      const docType = d.category || 'KYC Document';
      return {
        key: `${docType}::${d.name}`,
        label: `${docType} (${d.name})`,
      };
    });
  };

  const oldDocs = getSupplierDocItems(oldSup);
  const newDocs = getSupplierDocItems(newSup);

  const oldCounts = new Map<string, number>();
  oldDocs.forEach((d) => oldCounts.set(d.key, (oldCounts.get(d.key) || 0) + 1));

  const newCounts = new Map<string, number>();
  newDocs.forEach((d) => newCounts.set(d.key, (newCounts.get(d.key) || 0) + 1));

  const addedLabels: string[] = [];
  newDocs.forEach((d) => {
    const prevCount = oldCounts.get(d.key) || 0;
    if (prevCount > 0) {
      oldCounts.set(d.key, prevCount - 1);
    } else {
      addedLabels.push(d.label);
    }
  });

  const removedLabels: string[] = [];
  oldDocs.forEach((d) => {
    const nextCount = newCounts.get(d.key) || 0;
    if (nextCount > 0) {
      newCounts.set(d.key, nextCount - 1);
    } else {
      removedLabels.push(d.label);
    }
  });

  if (addedLabels.length > 0) {
    changes.push({
      field: 'Attached Supporting Documents',
      oldValue: `${oldDocs.length} File${oldDocs.length === 1 ? '' : 's'}`,
      newValue: addedLabels.join(', '),
    });
  }

  if (removedLabels.length > 0) {
    changes.push({
      field: 'Removed Supporting Documents',
      oldValue: removedLabels.join(', '),
      newValue: `${newDocs.length} File${newDocs.length === 1 ? '' : 's'} remaining`,
    });
  }

  return changes;
};

/**
 * Compares two PurchaseOrder records and returns field-by-field revision changes.
 */
export const diffPurchaseOrderFields = (oldPo: PurchaseOrder, newPo: PurchaseOrder): FieldChange[] => {
  const changes: FieldChange[] = [];

  const compare = (label: string, prev: unknown, next: unknown) => {
    const p = norm(prev);
    const n = norm(next);
    if (p !== n) {
      changes.push({
        field: label,
        oldValue: displayVal(p),
        newValue: displayVal(n),
      });
    }
  };

  compare('Supplier', oldPo.supplierName, newPo.supplierName);
  compare('PO Date', oldPo.poDate, newPo.poDate);
  compare('Buyer Order Ref', oldPo.buyerOrderNo, newPo.buyerOrderNo);
  compare('Supplier Ref', oldPo.supplierRef, newPo.supplierRef);
  compare('PO Type', oldPo.poType, newPo.poType);
  compare('Group Name', oldPo.groupName, newPo.groupName);
  compare('Invoice To', oldPo.invoiceTo, newPo.invoiceTo);
  compare('Despatch To', oldPo.dispatchTo, newPo.dispatchTo);
  compare('Division', oldPo.division, newPo.division);
  compare('For Factory', oldPo.forFactory, newPo.forFactory);
  compare('Payment Terms', oldPo.paymentTerms, newPo.paymentTerms);
  compare('Remarks / Dispatch Instructions', oldPo.remarks, newPo.remarks);
  compare('PO Status', oldPo.status, newPo.status);

  const compareCurrency = (label: string, prev?: number, next?: number) => {
    const p = Number(prev || 0);
    const n = Number(next || 0);
    if (Math.abs(p - n) > 0.009) {
      changes.push({
        field: label,
        oldValue: `₹${p.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        newValue: `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      });
    }
  };

  compareCurrency('Accessories Cartage', oldPo.accessoriesCartage, newPo.accessoriesCartage);
  compare('Other Charges Label', oldPo.accessoriesOthersFor, newPo.accessoriesOthersFor);
  compareCurrency('Other Charges Amount', oldPo.accessoriesOthersAmount, newPo.accessoriesOthersAmount);
  const oldDiscountAmt = Number(oldPo.discountAmount ?? oldPo.discount ?? 0);
  const newDiscountAmt = Number(newPo.discountAmount ?? newPo.discount ?? 0);
  const oldDiscountPct = Number(
    oldPo.discountPercent ??
      (oldDiscountAmt > 0 && oldPo.subtotalTaxable > 0
        ? Number(((oldDiscountAmt / oldPo.subtotalTaxable) * 100).toFixed(2))
        : 0)
  );
  const newDiscountPct = Number(
    newPo.discountPercent ??
      (newDiscountAmt > 0 && newPo.subtotalTaxable > 0
        ? Number(((newDiscountAmt / newPo.subtotalTaxable) * 100).toFixed(2))
        : 0)
  );
  if (Math.abs(oldDiscountPct - newDiscountPct) > 0.009 || Math.abs(oldDiscountAmt - newDiscountAmt) > 0.009) {
    changes.push({
      field: 'Discount',
      oldValue: `${oldDiscountPct}% (-₹${oldDiscountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })})`,
      newValue: `${newDiscountPct}% (-₹${newDiscountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })})`,
    });
  }
  compareCurrency('Subtotal Taxable', oldPo.subtotalTaxable, newPo.subtotalTaxable);
  compareCurrency('Total Input GST', oldPo.totalTax, newPo.totalTax);
  compareCurrency('Grand Total', oldPo.grandTotal, newPo.grandTotal);

  const formatItemsSummary = (items: PurchaseOrder['items']) =>
    (items || [])
      .map(
        (it) =>
          `${it.description} (${it.quantity} ${it.unit} @ ₹${Number(it.unitRate).toLocaleString('en-IN')}${Number(it.discountPercent || 0) > 0 ? ` | Disc ${it.discountPercent}%` : ''} | GST ${it.taxRatePercent}% | Due ${it.dueOn || '—'})`
      )
      .join('; ');

  const oldItemsStr = formatItemsSummary(oldPo.items || []);
  const newItemsStr = formatItemsSummary(newPo.items || []);
  if (oldItemsStr !== newItemsStr) {
    changes.push({
      field: 'Line Items',
      oldValue: oldItemsStr || '—',
      newValue: newItemsStr || '—',
    });
  }

  return changes;
};
