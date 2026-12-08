import React, { useState, useMemo } from 'react';
import {
  PurchaseOrder,
  POLineItem,
  POType,
  POGroupName,
  POStatus,
} from '../types/purchaseOrder';
import { Supplier } from '../types/supplier';
import { SupplierChallan } from '../types/challan';
import { InventoryItem, Customer } from '../types';
import { COMPANY_CREDENTIALS } from '../data/mockData';
import { POPreviewModal } from './POPreviewModal';
import { AuditHistoryModal } from './AuditHistoryModal';
import {
  createAuditEntry,
  ensureInitialAuditHistory,
  diffPurchaseOrderFields,
  DEFAULT_AUDIT_USER,
} from '../utils/auditHelper';
import { useDebounce } from '../utils/useDebounce';
import {
  FileText,
  Plus,
  Search,
  Filter,
  RotateCcw,
  Eye,
  PackagePlus,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  Truck,
  Building2,
  Calendar,
  Layers,
  X,
  Trash2,
  ChevronRight,
  Download,
  DollarSign,
  Tag,
  ShieldCheck,
  Check,
  Barcode,
  Pencil,
  History,
  Lock,
} from 'lucide-react';

interface PurchaseOrderTabProps {
  purchaseOrders: PurchaseOrder[];
  onSavePO: (po: PurchaseOrder) => void;
  onInwardPO: (
    poId: string,
    itemInwards: { itemId: string; inwardQty: number; inwardRate?: number; serialNumbers?: string[] }[],
    grnMetadata: {
      challanInvoiceNo: string;
      challanDate: string;
      eWayBillNo?: string;
      vehicleNo?: string;
      weighbridgeNo?: string;
      grnWeight?: string;
      receivedBy: string;
      notes?: string;
    }
  ) => void;
  onAddNewInventoryItem?: (item: InventoryItem) => void;
  suppliers: Supplier[];
  inventory: InventoryItem[];
  customers: Customer[];
  challans?: SupplierChallan[];
  currentSubView?: 'create_po' | 'search_po';
  onSubViewChange?: (view: 'create_po' | 'search_po') => void;
}

export const PurchaseOrderTab: React.FC<PurchaseOrderTabProps> = ({
  purchaseOrders,
  onSavePO,
  onInwardPO,
  onAddNewInventoryItem,
  suppliers,
  inventory,
  customers,
  challans = [],
  currentSubView = 'search_po',
  onSubViewChange,
}) => {
  const [activeSubView, setActiveSubView] = useState<'create_po' | 'search_po'>(currentSubView);

  // Sync subview
  React.useEffect(() => {
    if (currentSubView) setActiveSubView(currentSubView);
  }, [currentSubView]);

  const switchView = (view: 'create_po' | 'search_po') => {
    setActiveSubView(view);
    onSubViewChange?.(view);
  };

  // Modals & UI feedback state
  const [viewingPO, setViewingPO] = useState<PurchaseOrder | null>(null);
  const [viewingDraftMode, setViewingDraftMode] = useState<boolean>(false);
  const [editingPO, setEditingPO] = useState<PurchaseOrder | null>(null);
  const [historyPO, setHistoryPO] = useState<PurchaseOrder | null>(null);
  const [editingLineItemId, setEditingLineItemId] = useState<string | null>(null);
  const [inwardingPO, setInwardingPO] = useState<PurchaseOrder | null>(null);
  const [poFormError, setPoFormError] = useState<string | null>(null);
  const [itemEntryError, setItemEntryError] = useState<string | null>(null);
  const [poSuccessBanner, setPoSuccessBanner] = useState<{
    message: string;
    po?: PurchaseOrder;
  } | null>(null);
  const [showCancelConfirmModal, setShowCancelConfirmModal] = useState<boolean>(false);
  const [inwardModalError, setInwardModalError] = useState<string | null>(null);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const createPoBannerRef = React.useRef<HTMLDivElement | null>(null);

  // Step 1: Quick Add Master Item Shortcut State
  const [showQuickAddMasterModal, setShowQuickAddMasterModal] = useState<boolean>(false);
  const [quickItemCode, setQuickItemCode] = useState<string>('');
  const [quickItemName, setQuickItemName] = useState<string>('');
  const [quickItemCategory, setQuickItemCategory] = useState<string>('Solar Panel');
  const [quickItemHsn, setQuickItemHsn] = useState<string>('85017200');
  const [quickItemUnit, setQuickItemUnit] = useState<string>('Pcs');
  const [quickItemBuyRate, setQuickItemBuyRate] = useState<number>(10000);
  const [quickItemSellRate, setQuickItemSellRate] = useState<number>(12500);
  const [quickItemGst, setQuickItemGst] = useState<number>(12);

  const handleOpenQuickAddModal = () => {
    setQuickItemCode(`INV-${Math.floor(100 + Math.random() * 900)}`);
    setQuickItemName('');
    setQuickItemCategory('Solar Panel');
    setQuickItemHsn('85017200');
    setQuickItemUnit('Pcs');
    setQuickItemBuyRate(10000);
    setQuickItemSellRate(12500);
    setQuickItemGst(12);
    setQuickAddError(null);
    setShowQuickAddMasterModal(true);
  };

  // ---------------------------------------------------------------------------
  // CREATE PO FORM STATE
  // ---------------------------------------------------------------------------
  const todayStr = new Date().toISOString().split('T')[0];

  // Section 1: Items to be ordered
  const [buyerOrderNo, setBuyerOrderNo] = useState<string>('');

  // Section 2: Purchase Order Meta
  const [invoiceTo, setInvoiceTo] = useState<string>(
    'Sun Light Electric, Soaluk, Pursurah, Hooghly - 712410'
  );
  const [dispatchTo, setDispatchTo] = useState<string>('Main Warehouse Pursurah');
  const [poType, setPoType] = useState<POType>('Regular Procurement');
  const [groupName, setGroupName] = useState<POGroupName>('Solar Modules');
  const [shortCategory, setShortCategory] = useState<string>('NA');

  const [poDate, setPoDate] = useState<string>(todayStr);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');
  const [supplierRef, setSupplierRef] = useState<string>('NA');
  const [division, setDivision] = useState<string>('Solar EPC');
  const [forFactory, setForFactory] = useState<string>('Pursurah Godown');

  // Item Entry Row State
  const [selectedItemSku, setSelectedItemSku] = useState<string>('');
  const [itemDescription, setItemDescription] = useState<string>('');
  const [itemHsn, setItemHsn] = useState<string>('85017200');
  const [itemUnit, setItemUnit] = useState<string>('PCS');
  const [itemQuantity, setItemQuantity] = useState<number>(10);
  const [itemRate, setItemRate] = useState<number>(0);
  const [itemDiscountPercent, setItemDiscountPercent] = useState<string>('');
  const [itemTaxType, setItemTaxType] = useState<string>('GST');
  const [itemTaxSubType, setItemTaxSubType] = useState<string>('CGST + SGST');
  const [itemTaxRatePercent, setItemTaxRatePercent] = useState<number>(12);
  const [itemDueOn, setItemDueOn] = useState<string>(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [itemPosVar, setItemPosVar] = useState<number>(0);
  const [itemNegVar, setItemNegVar] = useState<number>(0);

  // Allocation sub-row
  const [allocCustomer, setAllocCustomer] = useState<string>('');
  const [allocQty, setAllocQty] = useState<number>(0);
  const [allocations, setAllocations] = useState<{ buyerName: string; quantity: number }[]>([]);

  // List of added items in current draft PO
  const [poItems, setPoItems] = useState<POLineItem[]>([]);

  // Commercial Terms & Logistical Settings
  const [paymentTerms, setPaymentTerms] = useState<string>('10 Days from LR Date');
  const [remarks, setRemarks] = useState<string>(
    'Please mention our corresponding P.O. no in challan/invoice.'
  );

  // Additional Expenses & Summary
  const [accessoriesCartage, setAccessoriesCartage] = useState<number>(0);
  const [accessoriesOthersFor, setAccessoriesOthersFor] = useState<string>('');
  const [accessoriesOthersAmount, setAccessoriesOthersAmount] = useState<number>(0);
  const [discountPercent, setDiscountPercent] = useState<number>(0);

  const handleSaveQuickMasterItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickItemName.trim()) {
      setQuickAddError('Please enter Item Description before saving.');
      return;
    }
    setQuickAddError(null);
    const cleanCode = (quickItemCode.trim() || `INV-${Date.now().toString().slice(-4)}`).toUpperCase();
    const newItem: InventoryItem = {
      id: `INV-${Date.now().toString().slice(-4)}`,
      code: cleanCode,
      name: quickItemName.trim(),
      nameBn: quickItemName.trim(),
      description: quickItemName.trim(),
      category: quickItemCategory as any,
      unit: quickItemUnit as any,
      hsnCode: quickItemHsn.trim() || '85017200',
      buyPrice: quickItemBuyRate,
      unitRate: quickItemSellRate,
      gstPercent: quickItemGst,
      gstRate: quickItemGst,
      cgstRate: quickItemGst / 2,
      sgstRate: quickItemGst / 2,
      igstRate: quickItemGst,
      stockLevel: 0, // Initial physical stock starts at 0 as per Step 1
      currentStock: 0,
      minStockAlert: 4,
      availableSerialNumbers: [], // Empty serial numbers array
    };

    if (onAddNewInventoryItem) {
      onAddNewInventoryItem(newItem);
    }

    setSelectedItemSku(cleanCode);
    setItemDescription(newItem.name);
    setItemUnit(newItem.unit);
    setItemHsn(newItem.hsnCode || '85017200');
    setItemRate(quickItemBuyRate);
    setItemTaxRatePercent(quickItemGst);
    setShowQuickAddMasterModal(false);
  };

  // When an inventory item is picked in the dropdown
  const handleSelectInventoryItem = (sku: string) => {
    if (sku === '__ADD_NEW_ITEM__') {
      handleOpenQuickAddModal();
      return;
    }
    setSelectedItemSku(sku);
    const found = inventory.find((it) => it.code === sku || (it as any).itemCode === sku);
    if (found) {
      setItemDescription(found.name);
      setItemHsn(found.hsnCode || '85017200');
      setItemUnit(found.unit || 'PCS');
      setItemRate(found.buyPrice || (found as any).purchasePrice || 0);
      setItemTaxRatePercent(found.gstPercent || found.gstRate || (found as any).taxRatePercent || 12);
    }
  };

  // Add allocation
  const handleAddAllocation = () => {
    if (!allocCustomer || allocQty <= 0) {
      setItemEntryError('Please select a Buyer and enter a valid allocation quantity (> 0).');
      return;
    }
    setItemEntryError(null);
    setAllocations((prev) => [...prev, { buyerName: allocCustomer, quantity: allocQty }]);
    setAllocCustomer('');
    setAllocQty(0);
  };

  // Add or Update Item in PO items list
  const handleAddItemToPo = () => {
    if (!itemDescription.trim() || itemQuantity <= 0 || itemRate <= 0) {
      setItemEntryError(
        'Please fill a valid Item Description, Quantity (> 0), and Rate (> 0) before clicking [+ Add].'
      );
      return;
    }

    if (editingLineItemId) {
      const existingRow = poItems.find((it) => it.id === editingLineItemId);
      const minAllowed = Number(existingRow?.inwardedQty || 0);
      if (minAllowed > 0 && itemQuantity < minAllowed) {
        setItemEntryError(
          `Cannot reduce quantity of "${itemDescription.trim()}" below already inwarded GRN stock (${minAllowed} ${itemUnit}).`
        );
        return;
      }
    }

    setItemEntryError(null);
    setPoFormError(null);

    const safeDiscountPct = Math.min(100, Math.max(0, Number(itemDiscountPercent) || 0));
    const grossAmount = Number((itemQuantity * itemRate).toFixed(2));
    const discountAmount = Number(((grossAmount * safeDiscountPct) / 100).toFixed(2));
    const totalTaxable = Number(Math.max(0, grossAmount - discountAmount).toFixed(2));
    const isInterState = itemTaxSubType === 'IGST';
    const taxAmount = Number(((totalTaxable * itemTaxRatePercent) / 100).toFixed(2));

    if (editingLineItemId) {
      setPoItems((prev) =>
        prev.map((it) =>
          it.id === editingLineItemId
            ? {
                ...it,
                itemCode: selectedItemSku || it.itemCode,
                description: itemDescription,
                hsnCode: itemHsn,
                unit: itemUnit,
                quantity: itemQuantity,
                allocations: allocations.length > 0 ? allocations : undefined,
                unitRate: itemRate,
                discountPercent: Number(safeDiscountPct.toFixed(2)),
                discountAmount,
                totalTaxable,
                taxType: itemTaxType,
                taxSubType: itemTaxSubType,
                taxRatePercent: itemTaxRatePercent,
                cgstAmount: isInterState ? 0 : Number((taxAmount / 2).toFixed(2)),
                sgstAmount: isInterState ? 0 : Number((taxAmount / 2).toFixed(2)),
                igstAmount: isInterState ? taxAmount : 0,
                totalWithTax: Number((totalTaxable + taxAmount).toFixed(2)),
                dueOn: itemDueOn,
                posVarPercent: itemPosVar,
                negVarPercent: itemNegVar,
              }
            : it
        )
      );
      setEditingLineItemId(null);
    } else {
      const newItem: POLineItem = {
        id: `POI-${Date.now()}`,
        itemCode: selectedItemSku || `ITEM-${poItems.length + 1}`,
        description: itemDescription,
        hsnCode: itemHsn,
        unit: itemUnit,
        quantity: itemQuantity,
        freeBalance: 0,
        allocations: allocations.length > 0 ? allocations : undefined,
        unitRate: itemRate,
        discountPercent: Number(safeDiscountPct.toFixed(2)),
        discountAmount,
        totalTaxable,
        taxType: itemTaxType,
        taxSubType: itemTaxSubType,
        taxRatePercent: itemTaxRatePercent,
        cgstAmount: isInterState ? 0 : Number((taxAmount / 2).toFixed(2)),
        sgstAmount: isInterState ? 0 : Number((taxAmount / 2).toFixed(2)),
        igstAmount: isInterState ? taxAmount : 0,
        totalWithTax: Number((totalTaxable + taxAmount).toFixed(2)),
        dueOn: itemDueOn,
        posVarPercent: itemPosVar,
        negVarPercent: itemNegVar,
        inwardedQty: 0,
      };

      setPoItems((prev) => [...prev, newItem]);
    }

    // Reset item input row
    setSelectedItemSku('');
    setItemDescription('');
    setItemQuantity(10);
    setItemRate(0);
    setItemDiscountPercent('');
    setAllocations([]);
  };

  const handleLoadLineItemToBuilder = (item: POLineItem) => {
    setEditingLineItemId(item.id);
    setSelectedItemSku(item.itemCode || '');
    setItemDescription(item.description || '');
    setItemHsn(item.hsnCode || '85017200');
    setItemUnit(item.unit || 'PCS');
    setItemQuantity(item.quantity || 1);
    setItemRate(item.unitRate || 0);
    setItemDiscountPercent(
      item.discountPercent !== undefined && Number(item.discountPercent) > 0
        ? String(item.discountPercent)
        : ''
    );
    setItemTaxType(item.taxType || 'GST');
    setItemTaxSubType(item.taxSubType || 'CGST + SGST');
    setItemTaxRatePercent(item.taxRatePercent ?? 12);
    setItemDueOn(item.dueOn || todayStr);
    setItemPosVar(item.posVarPercent || 0);
    setItemNegVar(item.negVarPercent || 0);
    setAllocations(item.allocations ? item.allocations.map((a) => ({ ...a })) : []);
    setItemEntryError(null);
  };

  const handleUpdateLineItemInline = (
    itemId: string,
    updates: { quantity?: number; unitRate?: number; discountPercent?: number; dueOn?: string }
  ) => {
    setPoItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const nextQty = updates.quantity !== undefined ? updates.quantity : it.quantity;
        const nextRate = updates.unitRate !== undefined ? updates.unitRate : it.unitRate;
        const nextDiscPct =
          updates.discountPercent !== undefined
            ? Math.min(100, Math.max(0, updates.discountPercent))
            : Number(it.discountPercent || 0);
        const nextDueOn = updates.dueOn !== undefined ? updates.dueOn : it.dueOn;
        const grossAmount = Number((nextQty * nextRate).toFixed(2));
        const discountAmount = Number(((grossAmount * nextDiscPct) / 100).toFixed(2));
        const totalTaxable = Number(Math.max(0, grossAmount - discountAmount).toFixed(2));
        const isInterState = it.taxSubType === 'IGST' || Number(it.igstAmount || 0) > 0;
        const taxAmount = Number(((totalTaxable * Number(it.taxRatePercent || 0)) / 100).toFixed(2));
        return {
          ...it,
          quantity: nextQty,
          unitRate: nextRate,
          discountPercent: Number(nextDiscPct.toFixed(2)),
          discountAmount,
          dueOn: nextDueOn,
          totalTaxable,
          cgstAmount: isInterState ? 0 : Number((taxAmount / 2).toFixed(2)),
          sgstAmount: isInterState ? 0 : Number((taxAmount / 2).toFixed(2)),
          igstAmount: isInterState ? taxAmount : 0,
          totalWithTax: Number((totalTaxable + taxAmount).toFixed(2)),
        };
      })
    );
    setPoFormError(null);
  };

  const handleRemovePoItem = (index: number) => {
    const target = poItems[index];
    if (target && Number(target.inwardedQty || 0) > 0) {
      setPoFormError(
        `Cannot remove "${target.description}" because ${target.inwardedQty} ${target.unit} has already been inwarded via GRN.`
      );
      return;
    }
    if (target && editingLineItemId === target.id) {
      setEditingLineItemId(null);
    }
    setPoItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Calculate Totals for Draft PO
  const draftTotals = useMemo(() => {
    const subtotalTaxable = poItems.reduce((acc, it) => acc + it.totalTaxable, 0);
    const rawTotalTax = poItems.reduce((acc, it) => acc + (it.totalWithTax - it.totalTaxable), 0);
    const safeDiscountPct = Math.min(100, Math.max(0, Number(discountPercent || 0)));
    const discountAmount = Number(((subtotalTaxable * safeDiscountPct) / 100).toFixed(2));
    const discountedTaxable = Math.max(0, subtotalTaxable - discountAmount);
    const totalTax = Number((rawTotalTax * (1 - safeDiscountPct / 100)).toFixed(2));
    const extraCharges = Number(accessoriesCartage || 0) + Number(accessoriesOthersAmount || 0);
    const netGrandTotal = Math.max(0, discountedTaxable + totalTax + extraCharges);

    return {
      subtotalTaxable: Number(subtotalTaxable.toFixed(2)),
      discountPercent: Number(safeDiscountPct.toFixed(2)),
      discountAmount,
      totalTax,
      grandTotal: Number(netGrandTotal.toFixed(2)),
    };
  }, [poItems, accessoriesCartage, accessoriesOthersAmount, discountPercent]);

  // Selected supplier details
  const activeSupplier = useMemo(() => {
    return suppliers.find((s) => s.id === selectedSupplierId);
  }, [suppliers, selectedSupplierId]);

  // Compute next sequential PO number safely (e.g. PO/SLE/2026-27/001)
  const getNextPoNumber = () => {
    let maxSeq = purchaseOrders.length;
    purchaseOrders.forEach((p) => {
      const m = p.poNumber?.match(/(\d+)$/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    });
    return `PO/SLE/2026-27/${String(maxSeq + 1).padStart(3, '0')}`;
  };

  // Enter Edit Mode for an existing Purchase Order
  const handleStartEditPO = (po: PurchaseOrder) => {
    const rawItems = (po.items || (po as any).lineItems || []).map((it: POLineItem) => ({
      ...it,
      inwardedQty: Number(it.inwardedQty || 0),
      allocations: it.allocations ? it.allocations.map((al) => ({ ...al })) : undefined,
    }));

    const matchedSupplier = suppliers.find(
      (s) => s.id === po.supplierId || s.companyName === po.supplierName
    );

    setEditingPO(po);
    setEditingLineItemId(null);
    setBuyerOrderNo(po.buyerOrderNo || '');
    setInvoiceTo(po.invoiceTo || 'Sun Light Electric, Soaluk, Pursurah, Hooghly - 712410');
    setDispatchTo(po.dispatchTo || 'Main Warehouse Pursurah');
    setPoType(po.poType || 'Regular Procurement');
    setGroupName(po.groupName || 'Solar Modules');
    setShortCategory(po.shortCategory || 'NA');
    setPoDate(po.poDate || todayStr);
    setSelectedSupplierId(matchedSupplier?.id || po.supplierId || '');
    setSupplierRef(po.supplierRef || 'NA');
    setDivision(po.division || 'Solar EPC');
    setForFactory(po.forFactory || 'Pursurah Godown');
    setPoItems(rawItems);
    setPaymentTerms(po.paymentTerms || '10 Days from LR Date');
    setRemarks(po.remarks || 'Please mention our corresponding P.O. no in challan/invoice.');
    setAccessoriesCartage(Number(po.accessoriesCartage || 0));
    setAccessoriesOthersFor(po.accessoriesOthersFor || '');
    setAccessoriesOthersAmount(Number(po.accessoriesOthersAmount || 0));
    const savedDiscountPct =
      po.discountPercent !== undefined && po.discountPercent !== null
        ? Number(po.discountPercent)
        : Number(po.discount || 0) > 0 && Number(po.subtotalTaxable || 0) > 0
        ? Number(((Number(po.discount) / Number(po.subtotalTaxable)) * 100).toFixed(2))
        : 0;
    setDiscountPercent(Math.min(100, Math.max(0, savedDiscountPct)));

    setSelectedItemSku('');
    setItemDescription('');
    setItemHsn('85017200');
    setItemUnit('PCS');
    setItemQuantity(10);
    setItemRate(0);
    setItemDiscountPercent('');
    setItemTaxSubType('CGST + SGST');
    setItemTaxRatePercent(12);
    setAllocations([]);
    setPoFormError(null);
    setItemEntryError(null);
    setViewingPO(null);
    setViewingDraftMode(false);
    switchView('create_po');
    setTimeout(() => {
      createPoBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  // Save, Update, or Preview PO
  const handleSavePurchaseOrder = (previewFirst = false) => {
    if (!selectedSupplierId || !activeSupplier) {
      setPoFormError(
        'Please select a Supplier from the Directory before previewing or saving this Purchase Order.'
      );
      createPoBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (poItems.length === 0) {
      const pendingDesc = itemDescription.trim();
      setPoFormError(
        pendingDesc
          ? `Click the [+ Add] button in Item Entry & Allocation to add "${pendingDesc}" to the Purchase Order items table.`
          : 'Please add at least one line item to the Purchase Order table using [+ Add].'
      );
      createPoBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    for (const it of poItems) {
      const qty = Number(it.quantity || 0);
      const inwarded = Number(it.inwardedQty || 0);
      if (qty <= 0) {
        setPoFormError(`Ordered quantity for "${it.description}" must be greater than 0.`);
        createPoBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (inwarded > 0 && qty < inwarded) {
        setPoFormError(
          `Cannot reduce quantity of "${it.description}" (${qty} ${it.unit}) below already inwarded GRN quantity (${inwarded} ${it.unit}).`
        );
        createPoBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    setPoFormError(null);
    setItemEntryError(null);

    let derivedStatus: POStatus = 'Open';
    if (editingPO) {
      if (editingPO.status === 'Cancelled') {
        derivedStatus = 'Cancelled';
      } else {
        const allFull = poItems.every((it) => Number(it.inwardedQty || 0) >= Number(it.quantity || 0));
        const anyInwarded = poItems.some((it) => Number(it.inwardedQty || 0) > 0);
        derivedStatus = allFull ? 'Fully Inwarded' : anyInwarded ? 'Partially Inwarded' : 'Open';
      }
    }

    const poNumber = editingPO
      ? editingPO.poNumber
      : previewFirst
      ? 'DRAFT-PREVIEW'
      : getNextPoNumber();

    const basePO: PurchaseOrder = {
      id: editingPO ? editingPO.id : previewFirst ? 'PO-DRAFT-PREVIEW' : `PO-${Date.now()}`,
      poNumber,
      poDate,
      buyerOrderNo: buyerOrderNo.trim() || undefined,
      invoiceTo,
      dispatchTo,
      poType,
      groupName,
      shortCategory,
      supplierId: activeSupplier.id,
      supplierName: activeSupplier.companyName,
      supplierGstin: activeSupplier.gstin,
      supplierAddress: activeSupplier.address,
      supplierPhone: activeSupplier.phone,
      supplierEmail: activeSupplier.email,
      supplierRef: supplierRef || 'NA',
      division,
      forFactory,
      items: poItems,
      paymentTerms,
      dispatchThrough: editingPO?.dispatchThrough || '',
      destination: editingPO?.destination || '',
      deliveryTerms: editingPO?.deliveryTerms || '',
      remarks,
      accessoriesCartage: Number(accessoriesCartage || 0),
      accessoriesOthersFor,
      accessoriesOthersAmount: Number(accessoriesOthersAmount || 0),
      discount: draftTotals.discountAmount,
      discountPercent: draftTotals.discountPercent,
      discountAmount: draftTotals.discountAmount,
      subtotalTaxable: draftTotals.subtotalTaxable,
      totalTax: draftTotals.totalTax,
      grandTotal: draftTotals.grandTotal,
      status: derivedStatus,
      createdBy: editingPO?.createdBy || DEFAULT_AUDIT_USER,
      createdAt: editingPO?.createdAt || new Date().toISOString(),
      ...(editingPO
        ? {
            updatedBy: DEFAULT_AUDIT_USER,
            updatedAt: new Date().toISOString(),
          }
        : {}),
      inwardLogs: editingPO?.inwardLogs || [],
    };

    if (previewFirst) {
      setViewingDraftMode(true);
      setViewingPO(basePO);
      return;
    }

    if (editingPO) {
      const baseHistory = ensureInitialAuditHistory(
        editingPO.auditHistory,
        editingPO.createdBy || DEFAULT_AUDIT_USER
      );
      const changes = diffPurchaseOrderFields(editingPO, basePO);
      const updatedPO: PurchaseOrder = {
        ...basePO,
        auditHistory:
          changes.length > 0
            ? [...baseHistory, createAuditEntry('UPDATED', DEFAULT_AUDIT_USER, changes)]
            : baseHistory,
      };
      onSavePO(updatedPO);
      setPoSuccessBanner({
        message: 'Purchase Order updated successfully!',
        po: updatedPO,
      });
      handleResetForm();
      switchView('search_po');
      return;
    }

    const createdPO: PurchaseOrder = {
      ...basePO,
      auditHistory: [
        createAuditEntry('CREATED', DEFAULT_AUDIT_USER, [
          { field: 'PO Number', oldValue: '—', newValue: basePO.poNumber },
          { field: 'Supplier', oldValue: '—', newValue: basePO.supplierName },
          {
            field: 'Grand Total',
            oldValue: '—',
            newValue: `₹${basePO.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
          },
        ]),
      ],
    };

    onSavePO(createdPO);
    setPoSuccessBanner({
      message: `Purchase Order ${createdPO.poNumber} generated successfully!`,
      po: createdPO,
    });
    handleResetForm();
    switchView('search_po');
  };

  const handleResetForm = () => {
    setEditingPO(null);
    setEditingLineItemId(null);
    setBuyerOrderNo('');
    setInvoiceTo('Sun Light Electric, Soaluk, Pursurah, Hooghly - 712410');
    setDispatchTo('Main Warehouse Pursurah');
    setPoType('Regular Procurement');
    setGroupName('Solar Modules');
    setSelectedSupplierId('');
    setSupplierRef('NA');
    setSelectedItemSku('');
    setItemDescription('');
    setItemQuantity(10);
    setItemRate(0);
    setItemDiscountPercent('');
    setAllocations([]);
    setPoItems([]);
    setAccessoriesCartage(0);
    setAccessoriesOthersFor('');
    setAccessoriesOthersAmount(0);
    setDiscountPercent(0);
    setPoFormError(null);
    setItemEntryError(null);
  };

  const handleCancelCreatePo = () => {
    const hasDraftContent =
      Boolean(editingPO) ||
      poItems.length > 0 ||
      Boolean(selectedSupplierId) ||
      Boolean(buyerOrderNo.trim()) ||
      Boolean(itemDescription.trim());

    if (hasDraftContent) {
      setShowCancelConfirmModal(true);
      return;
    }
    handleResetForm();
    switchView('search_po');
  };

  // ---------------------------------------------------------------------------
  // SEARCH PO STATE & FILTERING
  // ---------------------------------------------------------------------------
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [filterSupplier, setFilterSupplier] = useState<string>('All');
  const [filterCreatedBy, setFilterCreatedBy] = useState<string>('All');
  const [filterPoNo, setFilterPoNo] = useState<string>('');
  const [filterFromDate, setFilterFromDate] = useState<string>('');
  const [filterToDate, setFilterToDate] = useState<string>('');

  const debouncedPoNo = useDebounce(filterPoNo, 250);

  const filteredPOs = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (filterStatus !== 'All' && po.status !== filterStatus) return false;
      if (filterSupplier !== 'All' && po.supplierId !== filterSupplier && po.supplierName !== filterSupplier) return false;
      if (filterCreatedBy !== 'All' && po.createdBy !== filterCreatedBy) return false;
      if (debouncedPoNo.trim()) {
        const q = debouncedPoNo.toLowerCase().trim();
        if (!po.poNumber.toLowerCase().includes(q)) return false;
      }
      if (filterFromDate && po.poDate < filterFromDate) return false;
      if (filterToDate && po.poDate > filterToDate) return false;
      return true;
    });
  }, [purchaseOrders, filterStatus, filterSupplier, filterCreatedBy, debouncedPoNo, filterFromDate, filterToDate]);

  // Statistics
  const poStats = useMemo(() => {
    const totalCount = purchaseOrders.length;
    const openCount = purchaseOrders.filter((po) => po.status === 'Open').length;
    const partialCount = purchaseOrders.filter((po) => po.status === 'Partially Inwarded').length;
    const fullyCount = purchaseOrders.filter((po) => po.status === 'Fully Inwarded').length;
    return { totalCount, openCount, partialCount, fullyCount };
  }, [purchaseOrders]);

  // ---------------------------------------------------------------------------
  // INWARD GRN MODAL STATE
  // ---------------------------------------------------------------------------
  const [inwardQuantities, setInwardQuantities] = useState<Record<string, string>>({});
  const [inwardRates, setInwardRates] = useState<Record<string, number>>({});
  const [inwardSerials, setInwardSerials] = useState<Record<string, string[]>>({});
  const [inwardSerialText, setInwardSerialText] = useState<Record<string, string>>({});
  const [grnChallanNo, setGrnChallanNo] = useState<string>('');
  const [grnDate, setGrnDate] = useState<string>(todayStr);
  const [grnEwbNo, setGrnEwbNo] = useState<string>('');
  const [grnVehicleNo, setGrnVehicleNo] = useState<string>('WB 18AP2877');
  const [grnWeighbridgeNo, setGrnWeighbridgeNo] = useState<string>('WB-7821');
  const [grnWeight, setGrnWeight] = useState<string>('490.0');
  const [grnReceivedBy, setGrnReceivedBy] = useState<string>('Haradhan Patra');
  const [grnNotes, setGrnNotes] = useState<string>('');

  const handleAutoGenerateItemSerials = (itemId: string, itemCode: string, qty: number) => {
    if (qty <= 0) return;
    const cleanSku = (itemCode || 'SKU').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
    const randSeed = Math.floor(100 + Math.random() * 900);
    const generated = Array.from(
      { length: qty },
      (_, i) => `SN-${cleanSku}-${randSeed}-${String(i + 1).padStart(3, '0')}`
    );
    setInwardSerials((prev) => ({ ...prev, [itemId]: generated }));
    setInwardSerialText((prev) => ({ ...prev, [itemId]: generated.join(', ') }));
  };

  const handleUpdateItemSerialText = (itemId: string, text: string) => {
    setInwardSerialText((prev) => ({ ...prev, [itemId]: text }));
    const split = text
      .split(/[\n,;\t]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0);
    setInwardSerials((prev) => ({ ...prev, [itemId]: split }));
  };

  const handleOpenInwardModal = (po: PurchaseOrder) => {
    setInwardModalError(null);
    setInwardingPO(po);
    const initialQtys: Record<string, string> = {};
    const initialRates: Record<string, number> = {};
    const initialSerials: Record<string, string[]> = {};
    const initialSerialText: Record<string, string> = {};

    const poItemsList = po.items || (po as any).lineItems || [];
    poItemsList.forEach((it: POLineItem) => {
      const effectivePoRate =
        Number(it.discountPercent || 0) > 0 && Number(it.quantity || 0) > 0
          ? Number((Number(it.totalTaxable || 0) / Number(it.quantity)).toFixed(2))
          : Number(it.unitRate || 0);
      initialQtys[it.id] = ''; // Start blank so user manually enters Recv Qty at GRN time
      initialRates[it.id] = effectivePoRate; // Default pre-filled with net PO Rate after item discount
      initialSerials[it.id] = []; // Do not pre-generate serials until user enters Recv Qty or clicks Auto-Generate
      initialSerialText[it.id] = '';
    });

    setInwardQuantities(initialQtys);
    setInwardRates(initialRates);
    setInwardSerials(initialSerials);
    setInwardSerialText(initialSerialText);
    setGrnChallanNo(`CH-${Date.now().toString().slice(-6)}`);
    setGrnDate(todayStr);
    setGrnEwbNo('');
    setGrnVehicleNo('WB 18AP2877');
    setGrnWeighbridgeNo(`WB-${Math.floor(1000 + Math.random() * 9000)}`);
    setGrnWeight('490.0');
    setGrnNotes('');
  };

  const handleConfirmInward = () => {
    if (!inwardingPO) return;
    if (!grnChallanNo.trim()) {
      setInwardModalError('Please enter a Supplier Invoice / Delivery Challan Number.');
      return;
    }

    const itemsToInward: { itemId: string; inwardQty: number; inwardRate?: number; serialNumbers?: string[] }[] = [];
    let totalInwardedThisStage = 0;

    const poItemsList = inwardingPO.items || (inwardingPO as any).lineItems || [];
    for (const item of poItemsList) {
      const balance = Math.max(0, item.quantity - (item.inwardedQty || 0));
      const rawQtyStr = inwardQuantities[item.id] ?? '';
      const enteredQty = rawQtyStr.trim() === '' ? 0 : Number(rawQtyStr);
      const effectivePoRate =
        Number(item.discountPercent || 0) > 0 && Number(item.quantity || 0) > 0
          ? Number((Number(item.totalTaxable || 0) / Number(item.quantity)).toFixed(2))
          : Number(item.unitRate || 0);
      const enteredRate = Number(inwardRates[item.id] !== undefined ? inwardRates[item.id] : effectivePoRate);
      const serials = (inwardSerials[item.id] || []).filter((s) => s.trim().length > 0);

      if (Number.isNaN(enteredQty) || enteredQty < 0) {
        setInwardModalError(`Please enter a valid receive quantity for "${item.description}".`);
        return;
      }

      if (enteredQty > balance) {
        setInwardModalError(
          `Inward quantity for "${item.description}" cannot exceed remaining balance of ${balance} ${item.unit}.`
        );
        return;
      }
      if (enteredQty > 0) {
        // Enforce 1:1 Serial Number Capture
        if (serials.length !== enteredQty) {
          setInwardModalError(
            `Serial Number Mismatch for "${item.description}": received quantity is ${enteredQty}, but ${serials.length} serial numbers are entered. Click "Auto-Generate Serials" or enter ${enteredQty} serials.`
          );
          return;
        }

        itemsToInward.push({
          itemId: item.id,
          inwardQty: enteredQty,
          inwardRate: enteredRate > 0 ? enteredRate : item.unitRate,
          serialNumbers: serials,
        });
        totalInwardedThisStage += enteredQty;
      }
    }

    if (totalInwardedThisStage <= 0) {
      setInwardModalError('Please enter at least 1 unit to inward in this GRN stage.');
      return;
    }

    setInwardModalError(null);
    const poNumberRef = inwardingPO.poNumber;
    onInwardPO(inwardingPO.id, itemsToInward, {
      challanInvoiceNo: grnChallanNo,
      challanDate: grnDate,
      eWayBillNo: grnEwbNo,
      vehicleNo: grnVehicleNo,
      weighbridgeNo: grnWeighbridgeNo,
      grnWeight: grnWeight,
      receivedBy: grnReceivedBy,
      notes: grnNotes,
    });

    setPoSuccessBanner({
      message: `GRN Inward successfully recorded against PO ${poNumberRef}! Stock and serial numbers updated.`,
    });
    setInwardingPO(null);
  };

  // Helper to compile chronological multi-consignment GRN history rows for any PO
  const getGrnHistoryForPO = (po: PurchaseOrder, allChallans: SupplierChallan[] = []) => {
    const historyRows: {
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
    }[] = [];

    // 1. Gather from PO's inwardLogs
    const logs = po.inwardLogs || [];
    logs.forEach((log) => {
      const matchedItem = (po.items || (po as any).lineItems || []).find((i: any) => i.id === log.itemId);
      const poQty = log.poQty || matchedItem?.quantity || 0;
      const poRate = log.poRate || matchedItem?.unitRate || 0;
      const recvQty = log.quantity || 0;
      const recvRate = log.recvRate || poRate;
      const addlCharge = log.addlCharge || 0;
      const amount = log.amount || (recvQty * recvRate + addlCharge);

      const matchedChallan = allChallans.find(
        (c) => c.challanCode === log.grnNo || c.challanInvoiceNo === log.supplierInvoiceNo
      );

      historyRows.push({
        id: log.id,
        poNumber: po.poNumber,
        itemName: log.itemDescription || matchedItem?.description || 'Solar Equipment',
        poQty,
        poRate,
        recvQty,
        recvRate,
        addlCharge,
        amount,
        invoiceNo: log.supplierInvoiceNo || matchedChallan?.challanInvoiceNo || 'CH-Pending',
        invoiceDate: log.invoiceDate || log.date || matchedChallan?.challanDate || po.poDate,
        grnNo: log.grnNo,
        weighbridgeNo: log.weighbridgeNo || (matchedChallan?.eWayBillNo ? `WB-${matchedChallan.eWayBillNo.slice(-6)}` : `WB-${log.grnNo.slice(-4)}`),
        vehicleNo: log.vehicleNo || matchedChallan?.vehicleNo || 'WB 18AP2877',
        grnDate: log.date || matchedChallan?.challanDate || po.poDate,
        grnWeight: String(log.grnWeight || (recvQty > 0 ? (recvQty * 24.5).toFixed(1) : '—')),
        note: log.notes || matchedChallan?.notes || 'Inward verified and stock updated.',
      });
    });

    // 2. Also incorporate linked challans in global ERP repository
    allChallans.forEach((chal) => {
      if (chal.notes?.includes(po.poNumber) || chal.challanInvoiceNo?.includes(po.poNumber)) {
        const alreadyCaptured = historyRows.some((r) => r.grnNo === chal.challanCode);
        if (!alreadyCaptured && chal.items) {
          chal.items.forEach((ci) => {
            const matchedItem = (po.items || (po as any).lineItems || []).find(
              (i: any) => i.itemCode === ci.matchingSkuCode || i.description === ci.itemDescription
            );
            const poQty = matchedItem?.quantity || ci.quantity;
            const poRate = matchedItem?.unitRate || ci.unitPrice;
            const recvQty = ci.quantity;
            const recvRate = ci.unitPrice;
            const addlCharge = 0;
            const amount = recvQty * recvRate + addlCharge;

            historyRows.push({
              id: ci.id,
              poNumber: po.poNumber,
              itemName: ci.itemDescription,
              poQty,
              poRate,
              recvQty,
              recvRate,
              addlCharge,
              amount,
              invoiceNo: chal.challanInvoiceNo,
              invoiceDate: chal.challanDate,
              grnNo: chal.challanCode || `GRN-${chal.id.slice(-6)}`,
              weighbridgeNo: chal.eWayBillNo ? `WB-${chal.eWayBillNo.slice(-6)}` : `WB-${chal.id.slice(-4)}`,
              vehicleNo: chal.vehicleNo || 'WB 18AP2877',
              grnDate: chal.challanDate,
              grnWeight: String((recvQty * 24.5).toFixed(1)),
              note: chal.notes || 'Inward verified and stock updated.',
            });
          });
        }
      }
    });

    return historyRows;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Module Navigation Header */}
      <div className="bg-gradient-to-r from-[#0f4e56] via-[#005963] to-[#0f4e56] text-white rounded-2xl md:rounded-3xl p-5 md:p-6 shadow-xl border border-[#164e63] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center space-x-3.5">
            <div className="p-3 rounded-2xl bg-black/25 border border-white/20 shadow-inner">
              <PackagePlus className="w-7 h-7 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl md:text-2xl font-black tracking-tight text-white">
                  Purchase Order (P.O.) Management
                </h1>
                <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-slate-950 px-2.5 py-0.5 rounded-full shadow-xs">
                  Procurement ERP
                </span>
              </div>
              <p className="text-xs text-emerald-100/80">
                Equipment Purchase Orders • Multi-Stage GRN Inwarding • Supplier Procurement Lifecycle
              </p>
            </div>
          </div>

          {/* Sub-tab Navigation Switcher Pills */}
          <div className="flex items-center bg-black/30 p-1.5 rounded-2xl border border-white/15 w-fit">
            <button
              type="button"
              onClick={() => {
                if (editingPO) handleResetForm();
                switchView('create_po');
              }}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeSubView === 'create_po'
                  ? 'bg-emerald-500 text-slate-950 shadow-md scale-[1.02]'
                  : 'text-emerald-100 hover:text-white hover:bg-white/10'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{editingPO ? 'Edit PO' : 'Create PO'}</span>
            </button>

            <button
              type="button"
              onClick={() => switchView('search_po')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeSubView === 'search_po'
                  ? 'bg-emerald-500 text-slate-950 shadow-md scale-[1.02]'
                  : 'text-emerald-100 hover:text-white hover:bg-white/10'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>Search PO</span>
              <span className="ml-1 bg-black/30 text-white text-[10px] px-1.5 py-0.5 rounded-full font-mono">
                {purchaseOrders.length}
              </span>
            </button>
          </div>
        </div>

        {/* Informative Sub-header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-emerald-100/90 gap-2">
          <div className="flex items-center space-x-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
              Procurement Hub:
            </span>
            <strong className="text-white bg-white/15 px-2.5 py-0.5 rounded-md border border-white/15 font-mono">
              SOALUK, Pursurah, Hooghly • WB 19
            </strong>
          </div>
          <div className="text-[11px] text-emerald-200/80">
            GSTIN: <strong className="text-white font-mono">19AZEPP1218L1Z5</strong> • Enlisted Supplier Network
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SCREEN 1: CREATE PO                                                   */}
      {/* ===================================================================== */}
      {activeSubView === 'create_po' && (
        <div ref={createPoBannerRef} className="space-y-6">
          {/* Inline Validation Banner */}
          {poFormError && (
            <div className="bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-400 dark:border-rose-700 text-rose-800 dark:text-rose-200 px-4 py-3 rounded-2xl shadow-md flex items-center justify-between gap-3 animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5 text-xs font-bold">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{poFormError}</span>
              </div>
              <button
                type="button"
                onClick={() => setPoFormError(null)}
                className="p-1 text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* SECTION 1: "Items to be Ordered" Ribbon */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl md:rounded-3xl shadow-lg overflow-hidden">
            <div className="bg-[#0f4e56] text-white px-5 py-3 font-black text-sm flex items-center justify-between">
              <span>Items to be Ordered</span>
              <span className="text-[10px] bg-emerald-400 text-slate-950 px-2 py-0.5 rounded-full uppercase font-bold">
                Order Linking
              </span>
            </div>

            <div className="p-4 sm:p-5 bg-slate-50/50 dark:bg-slate-800/30 text-xs">
              <div className="max-w-md space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Buyer Code &amp; Order No.</span>
                  {buyerOrderNo && (
                    <button
                      type="button"
                      onClick={() => setBuyerOrderNo('')}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer text-[11px]"
                    >
                      Clear ×
                    </button>
                  )}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={buyerOrderNo}
                    onChange={(e) => setBuyerOrderNo(e.target.value)}
                    placeholder="Search or enter Client Project Order (e.g. ORD-MON-101)"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: "Purchase Order" Main Form Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl md:rounded-3xl shadow-xl overflow-hidden">
            <div className="bg-[#0f4e56] text-white px-5 py-3 font-black text-sm flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {editingPO && <Pencil className="w-4 h-4 text-amber-300 shrink-0" />}
                <span>
                  {editingPO
                    ? `Edit Purchase Order • ${editingPO.poNumber}`
                    : 'Purchase Order'}
                </span>
              </div>
              <span
                className={`text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold ${
                  editingPO
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/20 text-white'
                }`}
              >
                {editingPO ? `EDITING • ${editingPO.status.toUpperCase()}` : 'DRAFT P.O.'}
              </span>
            </div>

            <div className="p-5 md:p-6 space-y-6 text-xs">
              {/* Top Meta Grid (Left & Right Column Setup) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 dark:bg-slate-800/50 p-4 md:p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
                {/* Left Column */}
                <div className="space-y-3.5">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Invoice To
                    </label>
                    <select
                      value={invoiceTo}
                      onChange={(e) => setInvoiceTo(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    >
                      <option value="Sun Light Electric, Soaluk, Pursurah, Hooghly - 712410">
                        Sun Light Electric, Soaluk, Pursurah, Hooghly - 712410
                      </option>
                      <option value="Sun Light Electric, Eastern Regional Hub, Kalyani - 741235">
                        Sun Light Electric, Eastern Regional Hub, Kalyani - 741235
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Despatch To
                    </label>
                    <select
                      value={dispatchTo}
                      onChange={(e) => setDispatchTo(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    >
                      <option value="Main Warehouse Pursurah">Main Warehouse Pursurah</option>
                      <option value="Kalyani Hub">Kalyani Hub</option>
                      <option value="Falta Godown">Falta Godown</option>
                      <option value="Site Direct Installation Site">Site Direct Installation Site</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        PO Type
                      </label>
                      <select
                        value={poType}
                        onChange={(e) => setPoType(e.target.value as POType)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      >
                        <option value="Regular Procurement">Regular Procurement</option>
                        <option value="High Sea">High Sea</option>
                        <option value="Job-Work">Job-Work</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Group Name
                      </label>
                      <select
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value as POGroupName)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      >
                        <option value="Solar Modules">Solar Modules</option>
                        <option value="Inverters">Inverters</option>
                        <option value="Battery">Battery</option>
                        <option value="Structures">Structures</option>
                        <option value="Cables">Cables</option>
                        <option value="BOS">BOS (Balance of System)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-bold bg-slate-100 dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                      <span>Short Category:</span>
                      <span className="font-mono text-[#0f4e56] dark:text-emerald-400">{shortCategory}</span>
                    </div>
                  </div>
                </div>

                {/* Right Column */}
                <div className="space-y-3.5">
                  {editingPO && (
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                        <span>PO Number (Sequence Locked)</span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                          <Lock className="w-3 h-3" />
                          Read-only
                        </span>
                      </label>
                      <input
                        type="text"
                        value={editingPO.poNumber}
                        readOnly
                        className="w-full bg-slate-100 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-black text-[#0f4e56] dark:text-emerald-400 cursor-not-allowed"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        value={poDate}
                        onChange={(e) => setPoDate(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Division
                      </label>
                      <select
                        value={division}
                        onChange={(e) => setDivision(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      >
                        <option value="Solar EPC">Solar EPC</option>
                        <option value="Distribution">Distribution</option>
                        <option value="Retail">Retail</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300">Supplier</label>
                      {selectedSupplierId && (
                        <button
                          type="button"
                          onClick={() => setSelectedSupplierId('')}
                          className="text-rose-500 hover:text-rose-600 text-[11px] cursor-pointer"
                        >
                          Clear ×
                        </button>
                      )}
                    </div>
                    <select
                      value={selectedSupplierId}
                      onChange={(e) => {
                        setSelectedSupplierId(e.target.value);
                        if (e.target.value) setPoFormError(null);
                      }}
                      className={`w-full bg-white dark:bg-slate-900 border rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56] ${
                        poFormError && !selectedSupplierId
                          ? 'border-rose-500 ring-2 ring-rose-500/20'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <option value="">-- Select Supplier from Directory --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.companyName} {s.gstin ? `(${s.gstin})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Supplier's Ref
                      </label>
                      <input
                        type="text"
                        value={supplierRef}
                        onChange={(e) => setSupplierRef(e.target.value)}
                        placeholder="Quotation / Ref No"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        For Factory
                      </label>
                      <select
                        value={forFactory}
                        onChange={(e) => setForFactory(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      >
                        <option value="Factory 1">Factory 1</option>
                        <option value="Pursurah Godown">Pursurah Godown</option>
                        <option value="Site Direct">Site Direct</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* ITEM ENTRY ROW & ALLOCATION CARD */}
              <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 md:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                  <h3 className="font-black text-xs text-[#0f4e56] dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Item Entry &amp; Allocation</span>
                  </h3>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full font-mono">
                    Free Balance: 0
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[2.4fr_1.45fr_1.15fr_1fr_1.5fr_1.6fr] gap-3 items-start">
                  {/* Inventory Picker & Description */}
                  <div className="sm:col-span-2 md:col-span-3 lg:col-span-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">
                        Description of Goods
                      </label>
                      <button
                        type="button"
                        onClick={handleOpenQuickAddModal}
                        className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
                        title="Quickly register new equipment SKU to Inventory Master without leaving PO"
                      >
                        <Plus className="w-3 h-3 stroke-[2.5]" />
                        <span>+ Add New Item to Master</span>
                      </button>
                    </div>
                    <select
                      value={selectedItemSku}
                      onChange={(e) => handleSelectInventoryItem(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56] mb-1.5"
                    >
                      <option value="">-- Pick from Inventory Master --</option>
                      <option value="__ADD_NEW_ITEM__" className="text-emerald-700 font-bold bg-emerald-50">
                        + Add New Item to Master...
                      </option>
                      {inventory.map((item) => (
                        <option key={item.id} value={item.code || (item as any).itemCode}>
                          [{item.code || (item as any).itemCode}] {item.name}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={2}
                      value={itemDescription}
                      onChange={(e) => setItemDescription(e.target.value)}
                      placeholder="Or enter complete technical equipment description..."
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56] resize-none"
                    />
                  </div>

                  {/* Quantity & Unit */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      Quantity &amp; Unit
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min="1"
                        value={itemQuantity}
                        onChange={(e) => setItemQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-center text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                      />
                      <select
                        value={itemUnit}
                        onChange={(e) => setItemUnit(e.target.value)}
                        className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-1.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        <option value="PCS">PCS</option>
                        <option value="NOS">NOS</option>
                        <option value="SET">SET</option>
                        <option value="MTR">MTR</option>
                        <option value="KG">KG</option>
                      </select>
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      HSN: <input
                        type="text"
                        value={itemHsn}
                        onChange={(e) => setItemHsn(e.target.value)}
                        className="w-20 bg-transparent border-b border-slate-300 dark:border-slate-700 text-[10px] px-1 font-mono"
                      />
                    </div>
                  </div>

                  {/* Unit Rate & Calculated Gross */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      Rate (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={itemRate}
                      onChange={(e) => setItemRate(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-right text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    />
                    <div className="text-[10px] font-mono text-slate-500 text-right">
                      Gross: ₹{(itemQuantity * itemRate).toLocaleString('en-IN')}
                    </div>
                  </div>

                  {/* Optional Item Discount (%) */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                      <span>Discount (%)</span>
                      <span className="text-[9px] font-normal text-slate-400">Optional</span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={itemDiscountPercent}
                        placeholder="0"
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setItemDiscountPercent('');
                            return;
                          }
                          const parsed = parseFloat(raw);
                          if (Number.isNaN(parsed)) {
                            setItemDiscountPercent('');
                            return;
                          }
                          setItemDiscountPercent(String(Math.min(100, Math.max(0, parsed))));
                        }}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl pl-2.5 pr-7 py-1.5 text-xs font-mono font-bold text-right text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-[#0f4e56]"
                      />
                      <span className="absolute right-2 text-[10px] font-black text-slate-500 dark:text-slate-400 pointer-events-none">
                        %
                      </span>
                    </div>
                    {(Number(itemDiscountPercent) || 0) > 0 ? (
                      <div className="text-[10px] font-mono text-rose-600 dark:text-rose-400 text-right">
                        -₹{(((itemQuantity * itemRate) * Math.min(100, Math.max(0, Number(itemDiscountPercent) || 0))) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    ) : (
                      <div className="text-[10px] font-mono text-slate-400 text-right">
                        No disc.
                      </div>
                    )}
                  </div>

                  {/* Tax Settings */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      TAX
                    </label>
                    <div className="flex gap-1">
                      <select
                        value={itemTaxSubType}
                        onChange={(e) => setItemTaxSubType(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-1.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                      >
                        <option value="CGST + SGST">CGST+SGST</option>
                        <option value="IGST">IGST</option>
                      </select>
                      <select
                        value={itemTaxRatePercent}
                        onChange={(e) => setItemTaxRatePercent(parseInt(e.target.value))}
                        className="w-16 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1.5 text-[11px] font-bold text-center text-slate-800 dark:text-slate-200"
                      >
                        <option value={0}>0%</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                        <option value={28}>28%</option>
                      </select>
                    </div>
                    <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 text-right">
                      {(() => {
                        const pct = Math.min(100, Math.max(0, Number(itemDiscountPercent) || 0));
                        const gross = itemQuantity * itemRate;
                        const net = Math.max(0, gross - (gross * pct) / 100);
                        return `+₹${((net * itemTaxRatePercent) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} GST`;
                      })()}
                    </div>
                  </div>

                  {/* Due On & Variance */}
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      Due on / Var (%)
                    </label>
                    <input
                      type="date"
                      value={itemDueOn}
                      onChange={(e) => setItemDueOn(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 mb-1"
                    />
                    <div className="flex items-center gap-1 text-[10px]">
                      <span>(+)</span>
                      <input
                        type="number"
                        value={itemPosVar}
                        onChange={(e) => setItemPosVar(parseFloat(e.target.value) || 0)}
                        className="w-10 bg-white dark:bg-slate-900 border border-slate-300 rounded px-1 text-center"
                      />
                      <span>(-)</span>
                      <input
                        type="number"
                        value={itemNegVar}
                        onChange={(e) => setItemNegVar(parseFloat(e.target.value) || 0)}
                        className="w-10 bg-white dark:bg-slate-900 border border-slate-300 rounded px-1 text-center"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Line-Item Calculation Preview */}
                {(() => {
                  const pct = Math.min(100, Math.max(0, Number(itemDiscountPercent) || 0));
                  const gross = Number((itemQuantity * itemRate).toFixed(2));
                  const discAmt = Number(((gross * pct) / 100).toFixed(2));
                  const netTaxable = Number(Math.max(0, gross - discAmt).toFixed(2));
                  const gstAmt = Number(((netTaxable * itemTaxRatePercent) / 100).toFixed(2));
                  const lineTotal = Number((netTaxable + gstAmt).toFixed(2));
                  return (
                    <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono">
                      <span className="font-sans font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider">
                        Live Item Calculation:
                      </span>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="text-slate-600 dark:text-slate-400">
                          Gross: <strong className="text-slate-900 dark:text-slate-100">₹{gross.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                        </span>
                        <span className={pct > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                          Disc ({pct}%): <strong>-₹{discAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          Net Taxable: <strong className="text-slate-900 dark:text-slate-100">₹{netTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                        </span>
                        <span className="text-teal-700 dark:text-teal-400">
                          GST ({itemTaxRatePercent}%): <strong>+₹{gstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                        </span>
                        <span className="text-[#0f4e56] dark:text-emerald-400 font-black">
                          Total With Tax: ₹{lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Sub-row: Client Project Allocation */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-3">
                  <span className="font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                    Allocation:
                  </span>
                  <select
                    value={allocCustomer}
                    onChange={(e) => setAllocCustomer(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs"
                  >
                    <option value="">-- Select Buyer / Customer --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={allocQty || ''}
                    onChange={(e) => setAllocQty(parseInt(e.target.value) || 0)}
                    className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleAddAllocation}
                    className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg font-bold text-xs cursor-pointer"
                  >
                    Allocate
                  </button>

                  {allocations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 ml-auto">
                      {allocations.map((a, i) => (
                        <span
                          key={i}
                          className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-300"
                        >
                          {a.buyerName}: {a.quantity}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    {editingLineItemId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLineItemId(null);
                          setSelectedItemSku('');
                          setItemDescription('');
                          setItemQuantity(10);
                          setItemRate(0);
                          setItemDiscountPercent('');
                          setAllocations([]);
                          setItemEntryError(null);
                        }}
                        className="px-3 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
                      >
                        Cancel Item Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleAddItemToPo}
                      className="px-4 py-2 bg-[#0f4e56] hover:bg-[#005963] text-white font-black rounded-xl shadow-md transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
                    >
                      {editingLineItemId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      <span>{editingLineItemId ? 'Update Item' : '+ Add'}</span>
                    </button>
                  </div>
                </div>

                {itemEntryError && (
                  <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[11px] font-bold">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{itemEntryError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setItemEntryError(null)}
                      className="text-amber-600 hover:text-amber-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Added Line Items Table */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#164e63] text-white font-black text-[11px] uppercase tracking-wider whitespace-nowrap">
                    <tr>
                      <th className="p-3 text-center w-10">#</th>
                      <th className="p-3 min-w-[180px]">Description of Goods</th>
                      <th className="p-3 text-center">HSN</th>
                      <th className="p-3 text-center">Qty</th>
                      <th className="p-3 text-right">Rate (₹)</th>
                      <th className="p-3 text-center">Disc (%)</th>
                      <th className="p-3 text-right">Taxable (₹)</th>
                      <th className="p-3 text-center">TAX</th>
                      <th className="p-3 text-right">Total with Tax (₹)</th>
                      <th className="p-3 text-center">Due on</th>
                      <th className="p-3 text-center w-20">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {poItems.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-8 text-center text-slate-400">
                          No items added yet. Configure above and click <strong>[+ Add]</strong>.
                        </td>
                      </tr>
                    ) : (
                      poItems.map((it, idx) => {
                        const inwarded = Number(it.inwardedQty || 0);
                        const hasInward = inwarded > 0;
                        const isQtyBelowInward = hasInward && Number(it.quantity) < inwarded;
                        const discPct = Number(it.discountPercent || 0);
                        const discAmt = Number(it.discountAmount || 0);
                        return (
                          <tr
                            key={it.id || idx}
                            className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                              editingLineItemId === it.id ? 'bg-sky-50/60 dark:bg-sky-950/20' : ''
                            }`}
                          >
                            <td className="p-3 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                            <td className="p-3">
                              <div className="font-bold text-slate-900 dark:text-slate-100">{it.description}</div>
                              <div className="text-[10px] text-slate-400 font-mono">SKU: {it.itemCode}</div>
                              {it.allocations && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {it.allocations.map((al, ai) => (
                                    <span key={ai} className="text-[9px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">
                                      Alloc: {al.buyerName} ({al.quantity})
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono">{it.hsnCode}</td>
                            <td className="p-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={hasInward ? inwarded : 1}
                                  value={it.quantity}
                                  onChange={(e) => {
                                    const nextQ = Math.max(0, parseInt(e.target.value, 10) || 0);
                                    handleUpdateLineItemInline(it.id, { quantity: nextQ });
                                    if (hasInward && nextQ < inwarded) {
                                      setPoFormError(
                                        `Cannot reduce quantity of "${it.description}" below already inwarded GRN quantity (${inwarded} ${it.unit}).`
                                      );
                                    }
                                  }}
                                  className={`w-16 bg-white dark:bg-slate-900 border rounded-lg px-1.5 py-1 text-center font-mono font-bold text-xs outline-none ${
                                    isQtyBelowInward
                                      ? 'border-rose-500 text-rose-600 ring-2 ring-rose-500/20'
                                      : 'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#0f4e56]'
                                  }`}
                                />
                                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                  {it.unit}
                                </span>
                              </div>
                              {hasInward && (
                                <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                                  Inwarded: {inwarded} {it.unit}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-right font-mono font-bold">
                              <div className="inline-flex items-center gap-1 justify-end">
                                <span className="text-slate-400">₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={it.unitRate}
                                  onChange={(e) =>
                                    handleUpdateLineItemInline(it.id, {
                                      unitRate: Math.max(0, parseFloat(e.target.value) || 0),
                                    })
                                  }
                                  className="w-24 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-right font-mono font-bold text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                                />
                              </div>
                            </td>
                            <td className="p-3 text-center font-mono">
                              <div className="inline-flex items-center gap-0.5 justify-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.01"
                                  value={discPct || ''}
                                  placeholder="0"
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    handleUpdateLineItemInline(it.id, {
                                      discountPercent: Number.isNaN(val) ? 0 : Math.min(100, Math.max(0, val)),
                                    });
                                  }}
                                  className="w-16 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 py-1 text-center font-mono font-bold text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-[#0f4e56]"
                                />
                                <span className="text-[10px] font-bold text-slate-400">%</span>
                              </div>
                              {discAmt > 0 && (
                                <div className="text-[10px] font-mono text-rose-600 dark:text-rose-400 mt-0.5 whitespace-nowrap">
                                  -₹{discAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-right font-mono font-bold whitespace-nowrap">
                              ₹{it.totalTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-center font-mono text-[10px] whitespace-nowrap">
                              {it.taxSubType} @ {it.taxRatePercent}%
                            </td>
                            <td className="p-3 text-right font-mono font-black text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              ₹{it.totalWithTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-center font-mono text-slate-600 dark:text-slate-400">
                              <input
                                type="date"
                                value={it.dueOn || ''}
                                onChange={(e) => handleUpdateLineItemInline(it.id, { dueOn: e.target.value })}
                                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200 outline-none focus:border-[#0f4e56]"
                              />
                            </td>
                            <td className="p-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleLoadLineItemToBuilder(it)}
                                  className="text-sky-600 hover:text-sky-700 p-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/50 cursor-pointer"
                                  title="Load item into builder to edit details"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {hasInward ? (
                                  <span
                                    className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                    title={`Locked: ${inwarded} ${it.unit} already inwarded via GRN`}
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePoItem(idx)}
                                    className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                    title="Remove item"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* COMMERCIAL TERMS & REMARKS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                {/* Mode/Terms of Payment */}
                <div className="space-y-1.5 flex flex-col justify-between">
                  <div>
                    <label className="font-black text-slate-700 dark:text-slate-300 uppercase text-[10px] tracking-wider block mb-1">
                      Mode / Terms of Payment
                    </label>
                    <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-1.5 max-h-36 overflow-y-auto space-y-1">
                      {[
                        '100% against Proforma',
                        '10 Days from LR Date',
                        '10 days from submission of bill',
                        '30 Days Credit',
                        '50% Advance & 50% on Delivery',
                      ].map((opt) => (
                        <div
                          key={opt}
                          onClick={() => setPaymentTerms(opt)}
                          className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer transition-colors flex items-center justify-between ${
                            paymentTerms === opt
                              ? 'bg-[#0f4e56] text-white font-bold shadow-xs'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span>{opt}</span>
                          {paymentTerms === opt && <Check className="w-3.5 h-3.5 text-amber-300" />}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Remarks / Dispatch Instructions */}
                <div className="space-y-1.5 flex flex-col">
                  <label className="font-black text-slate-700 dark:text-slate-300 uppercase text-[10px] tracking-wider block mb-1">
                    Remarks / Dispatch Instructions
                  </label>
                  <textarea
                    rows={4}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Please mention our corresponding P.O. no in challan/invoice..."
                    className="flex-1 w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56] resize-none"
                  />
                </div>
              </div>

              {/* Additional Expenses & Final Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-200 dark:border-slate-700">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                        Accessories Cartage (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={accessoriesCartage || ''}
                        onChange={(e) => setAccessoriesCartage(parseFloat(e.target.value) || 0)}
                        placeholder="Freight & cartage"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                        Discount (%)
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          value={discountPercent || ''}
                          onChange={(e) => {
                            const raw = parseFloat(e.target.value);
                            if (Number.isNaN(raw)) {
                              setDiscountPercent(0);
                            } else {
                              setDiscountPercent(Math.min(100, Math.max(0, raw)));
                            }
                          }}
                          placeholder="e.g. 5"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl pl-3 pr-9 py-1.5 text-xs font-mono font-bold"
                        />
                        <span className="absolute right-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 pointer-events-none">
                          %
                        </span>
                      </div>
                      {draftTotals.discountPercent > 0 && (
                        <p className="text-[10px] font-mono text-rose-600 dark:text-rose-400 mt-1">
                          Deducts -₹{draftTotals.discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({draftTotals.discountPercent}% of subtotal)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                        Accessories Others For
                      </label>
                      <input
                        type="text"
                        value={accessoriesOthersFor}
                        onChange={(e) => setAccessoriesOthersFor(e.target.value)}
                        placeholder="e.g. Special wooden crating"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                        Amount (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={accessoriesOthersAmount || ''}
                        onChange={(e) => setAccessoriesOthersAmount(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Grand Total Summary Box */}
                <div className="bg-slate-100 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 flex flex-col justify-between space-y-2">
                  <div className="space-y-1.5 text-xs font-mono">
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Subtotal Taxable:</span>
                      <strong className="text-slate-900 dark:text-slate-100">
                        ₹{draftTotals.subtotalTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                    <div className="flex justify-between text-teal-600 dark:text-teal-400">
                      <span>Total Input GST:</span>
                      <strong>₹{draftTotals.totalTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </div>
                    {(accessoriesCartage > 0 || accessoriesOthersAmount > 0) && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Cartage &amp; Other Expenses:</span>
                        <strong>+₹{(accessoriesCartage + accessoriesOthersAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                      </div>
                    )}
                    {(draftTotals.discountPercent > 0 || draftTotals.discountAmount > 0) && (
                      <div className="flex justify-between text-rose-600 dark:text-rose-400">
                        <span>Discount ({draftTotals.discountPercent}%):</span>
                        <strong>-₹{draftTotals.discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-300 dark:border-slate-700 flex justify-between items-baseline">
                    <span className="font-black text-sm uppercase text-slate-800 dark:text-slate-200">
                      Grand Total:
                    </span>
                    <span className="font-black text-xl font-mono text-[#0f4e56] dark:text-emerald-400">
                      ₹{draftTotals.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={handleCancelCreatePo}
                  className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer active:scale-95"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => handleSavePurchaseOrder(true)}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSavePurchaseOrder(false)}
                  className="px-6 py-2.5 bg-[#0f4e56] hover:bg-[#005963] text-white font-black rounded-xl text-xs shadow-md transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingPO ? 'Update Purchase Order' : 'Generate Purchase Order'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SCREEN 2: SEARCH PO                                                   */}
      {/* ===================================================================== */}
      {activeSubView === 'search_po' && (
        <div className="space-y-6">
          {/* Success Confirmation Banner */}
          {poSuccessBanner && (
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 px-4 py-3.5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5 text-xs font-bold">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{poSuccessBanner.message}</span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                {poSuccessBanner.po && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewingDraftMode(false);
                      setViewingPO(poSuccessBanner.po!);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View / Print PO</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPoSuccessBanner(null)}
                  className="p-1 text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Quick Statistics Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total POs</span>
                <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">{poStats.totalCount}</span>
                <span className="text-[11px] text-slate-400 block mt-0.5">Procurement contracts</span>
              </div>
              <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-2xl">
                <FileText className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Open POs</span>
                <span className="text-2xl font-black font-mono text-blue-600 dark:text-blue-400">{poStats.openCount}</span>
                <span className="text-[11px] text-slate-400 block mt-0.5">Awaiting dispatch</span>
              </div>
              <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-2xl">
                <Clock className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Partially Inwarded</span>
                <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400">{poStats.partialCount}</span>
                <span className="text-[11px] text-slate-400 block mt-0.5">Pending stage GRN</span>
              </div>
              <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-2xl">
                <Truck className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Fully Inwarded</span>
                <span className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">{poStats.fullyCount}</span>
                <span className="text-[11px] text-slate-400 block mt-0.5">Procurement completed</span>
              </div>
              <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-2xl">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Search & Filter Card with Dark Teal Header Ribbon */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl md:rounded-3xl shadow-xl overflow-hidden">
            <div className="bg-[#0f4e56] text-white px-5 py-3 font-black text-sm flex items-center justify-between">
              <span className="uppercase tracking-wider">PO SEARCH</span>
              <span className="text-[10px] bg-white/20 text-white px-2.5 py-0.5 rounded-full font-mono">
                {filteredPOs.length} Records Found
              </span>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Left Filters */}
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                      PO Status
                    </label>
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    >
                      <option value="All">All Statuses</option>
                      <option value="Open">Open</option>
                      <option value="Partially Inwarded">Partially Inwarded</option>
                      <option value="Fully Inwarded">Fully Inwarded</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-600 dark:text-slate-400">Supplier</label>
                      {filterSupplier !== 'All' && (
                        <button
                          type="button"
                          onClick={() => setFilterSupplier('All')}
                          className="text-rose-500 hover:text-rose-600 text-[11px] cursor-pointer"
                        >
                          Clear ×
                        </button>
                      )}
                    </div>
                    <select
                      value={filterSupplier}
                      onChange={(e) => setFilterSupplier(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    >
                      <option value="All">All Suppliers</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.companyName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                      Created By
                    </label>
                    <select
                      value={filterCreatedBy}
                      onChange={(e) => setFilterCreatedBy(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    >
                      <option value="All">All</option>
                      <option value="Haradhan Patra">Haradhan Patra</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </div>
                </div>

                {/* Right Filters */}
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                      PO No
                    </label>
                    <input
                      type="text"
                      placeholder="Search PO Number (e.g. SLE/PO/2026/001)"
                      value={filterPoNo}
                      onChange={(e) => setFilterPoNo(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                        PO Dated From
                      </label>
                      <input
                        type="date"
                        value={filterFromDate}
                        onChange={(e) => setFilterFromDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                        PO Dated To
                      </label>
                      <input
                        type="date"
                        value={filterToDate}
                        onChange={(e) => setFilterToDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterStatus('All');
                        setFilterSupplier('All');
                        setFilterCreatedBy('All');
                        setFilterPoNo('');
                        setFilterFromDate('');
                        setFilterToDate('');
                      }}
                      className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {}}
                      className="px-6 py-2 bg-[#0f4e56] hover:bg-[#005963] text-white font-black rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Search</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* PO Register Table */}
            <div className="border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#164e63] text-white font-black text-[11px] uppercase tracking-wider whitespace-nowrap">
                  <tr>
                    <th className="py-3 px-3 text-center">SL</th>
                    <th className="py-3 px-3">PO Number</th>
                    <th className="py-3 px-3 text-center">PO Date</th>
                    <th className="py-3 px-4">Supplier Name &amp; GSTIN</th>
                    <th className="py-3 px-4">Ordered Items Summary</th>
                    <th className="py-3 px-3 text-center">Ordered Qty</th>
                    <th className="py-3 px-3 text-center">Inwarded Qty</th>
                    <th className="py-3 px-3 text-center">Balance Qty</th>
                    <th className="py-3 px-3 text-right">Grand Total (₹)</th>
                    <th className="py-3 px-3 text-center">PO Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredPOs.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400">
                        <AlertCircle className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                        <div className="font-bold text-sm text-slate-600 dark:text-slate-400">
                          No Purchase Orders Found
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          Try adjusting search filters or click <strong>[Create PO]</strong> to issue a new order.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredPOs.map((po, idx) => {
                      const totalOrdered = po.items.reduce((s, it) => s + it.quantity, 0);
                      const totalInwarded = po.items.reduce((s, it) => s + (it.inwardedQty || 0), 0);
                      const balanceQty = Math.max(0, totalOrdered - totalInwarded);

                      return (
                        <tr key={po.id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-3 text-center font-mono text-slate-500 font-bold">{idx + 1}</td>
                          <td className="py-3.5 px-3 font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setViewingDraftMode(false);
                                setViewingPO(po);
                              }}
                              className="text-[#0e4252] dark:text-sky-400 font-bold underline decoration-sky-400/60 hover:text-amber-600 cursor-pointer transition-colors text-left"
                              title="Click to view full Purchase Order details & print"
                            >
                              {po.poNumber}
                            </button>
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {po.poDate}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100 min-w-[200px]">
                            <div>{po.supplierName}</div>
                            <div className="text-[10px] text-slate-400 font-mono font-normal">
                              GSTIN: {po.supplierGstin || 'Not recorded'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 min-w-[200px]">
                            <div className="space-y-0.5">
                              {po.items.map((it, i) => (
                                <div key={i} className="text-[11px] text-slate-700 dark:text-slate-300">
                                  <span className="font-semibold">{it.description}</span>{' '}
                                  <span className="text-slate-400 font-mono">({it.quantity} {it.unit})</span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                            {totalOrdered}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {totalInwarded}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-black text-amber-600 dark:text-amber-400">
                            {balanceQty}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono font-black text-slate-900 dark:text-white whitespace-nowrap">
                            ₹{po.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                po.status === 'Fully Inwarded'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                                  : po.status === 'Partially Inwarded'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-300 dark:border-blue-700'
                              }`}
                            >
                              {po.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Edit Purchase Order Button */}
                              {po.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEditPO(po)}
                                  className="bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-lg p-1.5 cursor-pointer transition-colors"
                                  title="Edit Purchase Order"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}

                              {/* History / Revision Log Button */}
                              <button
                                type="button"
                                onClick={() => setHistoryPO(po)}
                                className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg p-1.5 cursor-pointer transition-colors"
                                title="View PO Revision History"
                              >
                                <History className="w-4 h-4" />
                              </button>

                              {/* View / Print PO Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingDraftMode(false);
                                  setViewingPO(po);
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                                title="View & Print Purchase Order"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* Multi-stage GRN Inward Button */}
                              {po.status !== 'Fully Inwarded' && po.status !== 'Cancelled' ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenInwardModal(po)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] shadow-sm transition-all cursor-pointer flex items-center gap-1 active:scale-95"
                                  title="Inward goods against this PO"
                                >
                                  <PackagePlus className="w-3.5 h-3.5" />
                                  <span>+ Inward GRN</span>
                                </button>
                              ) : (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-0.5">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Inwarded</span>
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: MULTI-STAGE GRN INWARDING WIZARD                             */}
      {/* ===================================================================== */}
      {inwardingPO && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl w-full max-w-4xl lg:max-w-5xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-[#0f4e56] text-white p-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-white/20 rounded-xl">
                  <PackagePlus className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="font-black text-base">Inward Goods Against PO</h3>
                    <span className="font-mono text-emerald-300 font-bold">{inwardingPO.poNumber}</span>
                  </div>
                  <p className="text-[11px] text-emerald-100/80">
                    Vendor: <strong className="text-white">{inwardingPO.supplierName}</strong> • Destination: {inwardingPO.destination}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInwardingPO(null)}
                className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              {inwardModalError && (
                <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{inwardModalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInwardModalError(null)}
                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              {/* Inward Challan Meta Details */}
              <div className="bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Supplier Invoice / Challan No *
                  </label>
                  <input
                    type="text"
                    value={grnChallanNo}
                    onChange={(e) => setGrnChallanNo(e.target.value)}
                    placeholder="e.g. WB/SL/9921"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Challan Date
                  </label>
                  <input
                    type="date"
                    value={grnDate}
                    onChange={(e) => setGrnDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    value={grnVehicleNo}
                    onChange={(e) => setGrnVehicleNo(e.target.value)}
                    placeholder="e.g. WB 18AP2877"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Weighbridge Slip No
                  </label>
                  <input
                    type="text"
                    value={grnWeighbridgeNo}
                    onChange={(e) => setGrnWeighbridgeNo(e.target.value)}
                    placeholder="e.g. WB-449102"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    GRN Weight (Kgs)
                  </label>
                  <input
                    type="text"
                    value={grnWeight}
                    onChange={(e) => setGrnWeight(e.target.value)}
                    placeholder="e.g. 490.0"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              {/* Items Inwarding Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-slate-700 dark:text-slate-300">
                    Line Items Inward Receiving:
                  </span>
                  <span className="text-[10px] text-slate-500 italic">
                    Cap limit enforced per remaining balance • Recv Rate pre-filled with locked PO Rate
                  </span>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#164e63] text-white font-bold text-[10px] uppercase tracking-wider">
                        <tr>
                          {/* 1. PO No */}
                          <th className="p-2.5 text-center whitespace-nowrap">PO No</th>
                          {/* 2. Item Description */}
                          <th className="p-2.5 min-w-[200px]">Item Description</th>
                          {/* 3. PO Qty */}
                          <th className="p-2.5 text-center whitespace-nowrap">PO Qty</th>
                          {/* 4. PO Rate */}
                          <th className="p-2.5 text-right whitespace-nowrap">PO Rate</th>
                          {/* 5. UOM */}
                          <th className="p-2.5 text-center whitespace-nowrap">UOM</th>
                          {/* 6. Recv Qty */}
                          <th className="p-2.5 text-center whitespace-nowrap min-w-[115px]">Recv Qty *</th>
                          {/* 7. Pending Qty */}
                          <th className="p-2.5 text-center whitespace-nowrap min-w-[125px]">Pending Qty</th>
                          {/* 8. Recv Rate */}
                          <th className="p-2.5 text-right whitespace-nowrap min-w-[140px]">Recv Rate (₹) *</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                        {(inwardingPO.items || (inwardingPO as any).lineItems || []).map((it: POLineItem) => {
                          const orderedQty = it.quantity || 0;
                          const prevInwarded = it.inwardedQty || 0;
                          const maxAvailableBalance = Math.max(0, orderedQty - prevInwarded);

                          // 6. Current Recv Qty (blank "" by default)
                          const rawRecvQtyStr =
                            inwardQuantities[it.id] !== undefined ? inwardQuantities[it.id] : '';
                          const currentRecvQty =
                            rawRecvQtyStr.trim() === '' ? 0 : Math.max(0, Number(rawRecvQtyStr) || 0);

                          // 7. Pending Qty: (Ordered Qty - Prev Inwarded Qty) - Current Recv Qty
                          const pendingQty = Math.max(0, maxAvailableBalance - currentRecvQty);

                          // 8. Current Recv Rate (compare against net discounted PO rate if item discount applied)
                          const effectivePoRate =
                            Number(it.discountPercent || 0) > 0 && Number(it.quantity || 0) > 0
                              ? Number((Number(it.totalTaxable || 0) / Number(it.quantity)).toFixed(2))
                              : Number(it.unitRate || 0);
                          const currentRecvRate =
                            inwardRates[it.id] !== undefined ? inwardRates[it.id] : effectivePoRate;
                          const isRateModified = Number(currentRecvRate) !== effectivePoRate;

                          return (
                            <React.Fragment key={it.id}>
                              <tr
                                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                              >
                              {/* 1. PO No */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                  {inwardingPO.poNumber}
                                </span>
                              </td>

                              {/* 2. Item Description */}
                              <td className="p-2.5">
                                <div className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                  {it.description}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                                  <span>
                                    SKU: <strong className="text-slate-600 dark:text-slate-300">{it.itemCode}</strong>
                                  </span>
                                  {it.hsnCode && <span>| HSN: {it.hsnCode}</span>}
                                </div>
                              </td>

                              {/* 3. PO Qty */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-800 dark:text-slate-200">
                                  {orderedQty}
                                </span>
                              </td>

                              {/* 4. PO Rate */}
                              <td className="p-2.5 text-right whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                  ₹{effectivePoRate.toLocaleString('en-IN', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </span>
                                {Number(it.discountPercent || 0) > 0 && (
                                  <div className="text-[9px] font-mono text-rose-600 dark:text-rose-400">
                                    List ₹{Number(it.unitRate || 0).toLocaleString('en-IN')} (-{it.discountPercent}%)
                                  </div>
                                )}
                              </td>

                              {/* 5. UOM */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700 uppercase">
                                  {it.unit || 'PCS'}
                                </span>
                              </td>

                              {/* 6. Recv Qty */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <div className="flex flex-col items-center gap-0.5">
                                  <input
                                    type="number"
                                    min="0"
                                    max={maxAvailableBalance}
                                    value={rawRecvQtyStr}
                                    placeholder="Enter Qty"
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === '') {
                                        setInwardQuantities((prev) => ({ ...prev, [it.id]: '' }));
                                        return;
                                      }
                                      const parsed = parseInt(val, 10);
                                      if (Number.isNaN(parsed)) {
                                        setInwardQuantities((prev) => ({ ...prev, [it.id]: '' }));
                                        return;
                                      }
                                      const clamped = Math.min(maxAvailableBalance, Math.max(0, parsed));
                                      setInwardQuantities((prev) => ({ ...prev, [it.id]: String(clamped) }));
                                    }}
                                    className="w-24 bg-white dark:bg-slate-900 border-2 border-emerald-500 focus:ring-2 focus:ring-emerald-400 rounded-lg px-2 py-1 text-xs font-mono font-black text-center text-slate-900 dark:text-slate-100 placeholder:font-normal placeholder:text-slate-400 outline-none shadow-2xs"
                                    title={`Max allowable in this consignment: ${maxAvailableBalance}`}
                                  />
                                  <span className="text-[9px] text-slate-400 font-mono">
                                    Max: {maxAvailableBalance}
                                  </span>
                                </div>
                              </td>

                              {/* 7. Pending Qty */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                {pendingQty === 0 ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    <span>0 (Complete)</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                    <AlertCircle className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                    <span>{pendingQty} Pending</span>
                                  </span>
                                )}
                              </td>

                              {/* 8. Recv Rate */}
                              <td className="p-2.5 text-right whitespace-nowrap">
                                <div className="flex flex-col items-end gap-1">
                                  <div className="relative flex items-center">
                                    <span className="absolute left-2 text-slate-400 font-mono text-xs">₹</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={currentRecvRate}
                                      onChange={(e) => {
                                        const val = parseFloat(e.target.value) || 0;
                                        setInwardRates((prev) => ({ ...prev, [it.id]: val }));
                                      }}
                                      className={`w-28 pl-5 pr-2 py-1 text-xs font-mono font-bold text-right rounded-lg outline-none border-2 transition-all ${
                                        isRateModified
                                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 focus:ring-2 focus:ring-amber-400'
                                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:border-[#0f4e56]'
                                      }`}
                                      placeholder={String(effectivePoRate)}
                                    />
                                  </div>
                                  {isRateModified && (
                                    <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                                      <AlertTriangle className="w-2.5 h-2.5" />
                                      <span>Rate Diff (PO: ₹{effectivePoRate.toFixed(2)})</span>
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {maxAvailableBalance > 0 && (
                              <tr key={`${it.id}-serials`} className="bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-emerald-300 dark:border-emerald-800/80">
                                <td colSpan={8} className="p-3">
                                  <div className="bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700/80 rounded-xl p-3 space-y-2 shadow-2xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <Barcode className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                        <span className="font-extrabold text-xs text-slate-900 dark:text-slate-100">
                                          1:1 Equipment Serial Numbers Capture
                                        </span>
                                        <span className="text-[10px] text-slate-500">
                                          (Required: <strong>{currentRecvQty}</strong> serials)
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {(() => {
                                          const count = (inwardSerials[it.id] || []).filter((s) => s.trim().length > 0).length;
                                          if (currentRecvQty === 0 && count === 0) {
                                            return (
                                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                                <span>0 / 0 Serials (Enter Recv Qty)</span>
                                              </span>
                                            );
                                          }
                                          const isExact = count === currentRecvQty;
                                          return isExact ? (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                              <span>Exact Match ({count}/{currentRecvQty})</span>
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                                              <span>{count} / {currentRecvQty} Entered ({Math.abs(currentRecvQty - count)} {count < currentRecvQty ? 'needed' : 'excess'})</span>
                                            </span>
                                          );
                                        })()}

                                        <button
                                          type="button"
                                          disabled={currentRecvQty <= 0}
                                          onClick={() => handleAutoGenerateItemSerials(it.id, it.itemCode, currentRecvQty)}
                                          className={`px-2.5 py-1 rounded-lg font-bold text-[10px] shadow-xs flex items-center gap-1 transition-colors ${
                                            currentRecvQty > 0
                                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                                              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                          }`}
                                          title={
                                            currentRecvQty > 0
                                              ? 'Auto generate sequential serial numbers matching received quantity'
                                              : 'Enter Recv Qty first to auto-generate serial numbers'
                                          }
                                        >
                                          <span>
                                            {currentRecvQty > 0
                                              ? `Auto-Generate ${currentRecvQty} Serials`
                                              : 'Auto-Generate Serials'}
                                          </span>
                                        </button>
                                      </div>
                                    </div>

                                    <textarea
                                      rows={2}
                                      value={inwardSerialText[it.id] || ''}
                                      onChange={(e) => handleUpdateItemSerialText(it.id, e.target.value)}
                                      placeholder="Scan barcode or type serial numbers separated by comma, space or newline..."
                                      className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-lg p-2 font-mono text-[11px] text-slate-900 dark:text-slate-100 outline-none focus:ring-1 focus:ring-emerald-500"
                                    />

                                    {/* Preview badges */}
                                    {(inwardSerials[it.id] || []).length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1 pt-1 max-h-24 overflow-y-auto">
                                        {(inwardSerials[it.id] || []).map((sn, snIdx) => (
                                          <span
                                            key={snIdx}
                                            className="font-mono text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700"
                                          >
                                            #{snIdx + 1}: {sn}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Consignment Live Valuation Bar */}
                {(() => {
                  const poItemsList = inwardingPO.items || (inwardingPO as any).lineItems || [];
                  const totalUnits = poItemsList.reduce((acc: number, it: POLineItem) => {
                    const rawStr = inwardQuantities[it.id] ?? '';
                    const q = rawStr.trim() === '' ? 0 : Math.max(0, Number(rawStr) || 0);
                    return acc + q;
                  }, 0);
                  const totalTaxableValuation = poItemsList.reduce((acc: number, it: POLineItem) => {
                    const rawStr = inwardQuantities[it.id] ?? '';
                    const q = rawStr.trim() === '' ? 0 : Math.max(0, Number(rawStr) || 0);
                    const effRate =
                      Number(it.discountPercent || 0) > 0 && Number(it.quantity || 0) > 0
                        ? Number((Number(it.totalTaxable || 0) / Number(it.quantity)).toFixed(2))
                        : Number(it.unitRate || 0);
                    const r = Number(inwardRates[it.id] !== undefined ? inwardRates[it.id] : effRate) || 0;
                    return acc + q * r;
                  }, 0);

                  return (
                    <div className="mt-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-emerald-900 dark:text-emerald-300 uppercase text-[10px] tracking-wider">
                          Consignment Valuation:
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          (Calculated as Recv Qty × Recv Rate)
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-slate-600 dark:text-slate-400 text-[11px]">
                          Inwarding: <strong className="text-slate-900 dark:text-slate-100 font-mono">{totalUnits} Units</strong>
                        </span>
                        <span className="text-emerald-800 dark:text-emerald-300 font-bold text-xs font-mono">
                          Taxable Total: ₹{totalTaxableValuation.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Notes */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Inward Remarks &amp; Unloading Notes
                </label>
                <textarea
                  rows={2}
                  value={grnNotes}
                  onChange={(e) => setGrnNotes(e.target.value)}
                  placeholder="e.g. Unloaded at Pursurah Bay 2. Physical inspection verified OK."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#0f4e56]"
                />
              </div>
            </div>

            {/* Modal Footer (Action Buttons: Cancel / Confirm) */}
            <div className="bg-slate-50 dark:bg-slate-800/80 px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                Receiver: <strong className="text-slate-800 dark:text-slate-200">{grnReceivedBy}</strong>
              </span>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setInwardingPO(null)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmInward}
                  className="px-5 py-2 bg-[#0f4e56] hover:bg-[#005963] text-white font-black rounded-xl text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  <span>Confirm Inward &amp; Generate GRN</span>
                </button>
              </div>
            </div>

            {/* Dedicated GRN History Audit Section (Directly below active line items & action buttons) */}
            <div className="p-5 border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-blue-700 dark:text-blue-400 font-bold text-base mb-2">
                  GRN History
                </h4>
                {(() => {
                  const inwardingHistory = getGrnHistoryForPO(inwardingPO, challans);
                  if (inwardingHistory.length === 0) return null;
                  return (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mb-2">
                      Inward Consignments: <strong className="text-emerald-700 dark:text-emerald-400 font-bold">{inwardingHistory.length}</strong>
                    </span>
                  );
                })()}
              </div>

              {(() => {
                const inwardingHistory = getGrnHistoryForPO(inwardingPO, challans);
                if (inwardingHistory.length === 0) {
                  return (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 dark:text-slate-400 text-xs italic bg-white/60 dark:bg-slate-900/40">
                      No previous GRNs recorded against this PO yet.
                    </div>
                  );
                }

                return (
                  <div className="border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#008744] text-white font-bold text-[10px] uppercase tracking-wider">
                          <tr>
                            <th className="p-2.5 text-center whitespace-nowrap">PO No</th>
                            <th className="p-2.5 min-w-[200px]">Item Name</th>
                            <th className="p-2.5 text-center whitespace-nowrap">PO Qty.</th>
                            <th className="p-2.5 text-right whitespace-nowrap">PO Rate</th>
                            <th className="p-2.5 text-center whitespace-nowrap">Recv Qty.</th>
                            <th className="p-2.5 text-right whitespace-nowrap">Recv Rate</th>
                            <th className="p-2.5 text-right whitespace-nowrap">Addl Charge</th>
                            <th className="p-2.5 text-right whitespace-nowrap">Amount</th>
                            <th className="p-2.5 text-center whitespace-nowrap min-w-[130px]">Invoice/ Challan No</th>
                            <th className="p-2.5 text-center whitespace-nowrap">Invoice Date</th>
                            <th className="p-2.5 text-center whitespace-nowrap">GRN No.</th>
                            <th className="p-2.5 text-center whitespace-nowrap">Weighbridge No</th>
                            <th className="p-2.5 text-center whitespace-nowrap">Vehicle No</th>
                            <th className="p-2.5 text-center whitespace-nowrap">GRN Date</th>
                            <th className="p-2.5 text-center whitespace-nowrap">GRN Weight (Kgs)</th>
                            <th className="p-2.5 min-w-[160px]">Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 text-xs">
                          {inwardingHistory.map((row, idx) => (
                            <tr
                              key={row.id || `${row.grnNo}-${idx}`}
                              className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/50 transition-colors"
                            >
                              {/* 1. PO No */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                  {row.poNumber}
                                </span>
                              </td>

                              {/* 2. Item Name */}
                              <td className="p-2.5">
                                <span className="font-bold text-slate-900 dark:text-slate-100 block">
                                  {row.itemName}
                                </span>
                              </td>

                              {/* 3. PO Qty. */}
                              <td className="p-2.5 text-center whitespace-nowrap font-mono font-bold text-slate-800 dark:text-slate-200">
                                {row.poQty}
                              </td>

                              {/* 4. PO Rate */}
                              <td className="p-2.5 text-right whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                                ₹{Number(row.poRate || 0).toLocaleString('en-IN', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </td>

                              {/* 5. Recv Qty. */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                                  {row.recvQty}
                                </span>
                              </td>

                              {/* 6. Recv Rate */}
                              <td className="p-2.5 text-right whitespace-nowrap font-mono font-bold text-slate-900 dark:text-slate-100">
                                ₹{Number(row.recvRate || 0).toLocaleString('en-IN', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </td>

                              {/* 7. Addl Charge */}
                              <td className="p-2.5 text-right whitespace-nowrap font-mono text-slate-600 dark:text-slate-400">
                                {row.addlCharge > 0 ? (
                                  `+₹${Number(row.addlCharge).toLocaleString('en-IN', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}`
                                ) : (
                                  '₹0.00'
                                )}
                              </td>

                              {/* 8. Amount */}
                              <td className="p-2.5 text-right whitespace-nowrap font-mono font-black text-slate-900 dark:text-emerald-300">
                                ₹{Number(row.amount || 0).toLocaleString('en-IN', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </td>

                              {/* 9. Invoice/ Challan No */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">
                                  {row.invoiceNo}
                                </span>
                              </td>

                              {/* 10. Invoice Date */}
                              <td className="p-2.5 text-center whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {row.invoiceDate}
                              </td>

                              {/* 11. GRN No. */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-700">
                                  {row.grnNo}
                                </span>
                              </td>

                              {/* 12. Weighbridge No */}
                              <td className="p-2.5 text-center whitespace-nowrap font-mono text-[11px] text-slate-700 dark:text-slate-300">
                                {row.weighbridgeNo || '—'}
                              </td>

                              {/* 13. Vehicle No */}
                              <td className="p-2.5 text-center whitespace-nowrap font-mono font-bold uppercase text-slate-800 dark:text-slate-200">
                                {row.vehicleNo || '—'}
                              </td>

                              {/* 14. GRN Date */}
                              <td className="p-2.5 text-center whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {row.grnDate}
                              </td>

                              {/* 15. GRN Weight (Kgs) */}
                              <td className="p-2.5 text-center whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                                {row.grnWeight}
                              </td>

                              {/* 16. Note */}
                              <td className="p-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                                {row.note}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: PRINTABLE PURCHASE ORDER DETAILS & PREVIEW SHEET             */}
      {/* ===================================================================== */}
      <POPreviewModal
        po={viewingPO}
        suppliers={suppliers}
        grnHistory={viewingPO && !viewingDraftMode ? getGrnHistoryForPO(viewingPO, challans) : []}
        isDraft={viewingDraftMode}
        onClose={() => {
          setViewingPO(null);
          setViewingDraftMode(false);
        }}
        onEdit={!viewingDraftMode ? (po) => handleStartEditPO(po) : undefined}
        confirmLabel={editingPO ? 'Update Purchase Order' : 'Generate Purchase Order'}
        onConfirmGenerate={
          viewingDraftMode
            ? () => {
                setViewingPO(null);
                setViewingDraftMode(false);
                handleSavePurchaseOrder(false);
              }
            : undefined
        }
      />

      {/* MODAL 3: PO REVISION & AUDIT HISTORY MODAL */}
      {historyPO && (
        <AuditHistoryModal
          entityType="Purchase Order"
          entityId={historyPO.poNumber}
          entityName={historyPO.supplierName}
          auditHistory={historyPO.auditHistory}
          onClose={() => setHistoryPO(null)}
        />
      )}

      {/* Cancel Draft / Edit Confirmation Modal */}
      {showCancelConfirmModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-rose-600 text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-white" />
                <h3 className="font-black text-sm">
                  {editingPO
                    ? `Discard Changes to ${editingPO.poNumber}?`
                    : 'Discard Draft Purchase Order?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelConfirmModal(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-600 dark:text-slate-300">
              <p className="leading-relaxed">
                {editingPO ? (
                  <>
                    Any unsaved modifications to <strong>{editingPO.poNumber}</strong> will be lost
                    and you will return to the <strong>Search PO</strong> register.
                  </>
                ) : (
                  <>
                    You have unsaved line items or supplier selections in this draft Purchase Order.
                    Discarding will clear the form and return to the <strong>Search PO</strong> register.
                  </>
                )}
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCancelConfirmModal(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelConfirmModal(false);
                    handleResetForm();
                    switchView('search_po');
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl shadow-sm cursor-pointer"
                >
                  Discard &amp; Go to Search PO
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Quick Add Master Item Modal (Step 1 shortcut from PO Screen) */}
      {showQuickAddMasterModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="bg-[#0f4e56] text-white p-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Plus className="w-5 h-5 text-emerald-300" />
                <h3 className="font-bold text-sm text-white">Add New Item to Inventory Master</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickAddMasterModal(false)}
                className="text-white/80 hover:text-white text-lg font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveQuickMasterItem} className="p-5 space-y-3.5 text-xs">
              {quickAddError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 rounded-xl text-rose-700 dark:text-rose-200 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{quickAddError}</span>
                </div>
              )}
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-[11px]">
                ℹ Item will be registered in Stock Master with <strong>0 initial physical stock</strong> and an empty serial numbers pool []. Physical stock will only increase upon actual GRN inwarding.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Item Code / SKU *
                  </label>
                  <input
                    type="text"
                    value={quickItemCode}
                    onChange={(e) => setQuickItemCode(e.target.value.toUpperCase())}
                    required
                    placeholder="e.g. INV-HYB-5KW"
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg font-mono focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={quickItemCategory}
                    onChange={(e) => setQuickItemCategory(e.target.value)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="Solar Panel">Solar Panel</option>
                    <option value="Inverter">Inverter</option>
                    <option value="Battery">Battery</option>
                    <option value="Mounting Structure">Mounting Structure</option>
                    <option value="Cable & Wiring">Cable & Wiring</option>
                    <option value="Accessories">Accessories</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Item Description *
                </label>
                <input
                  type="text"
                  value={quickItemName}
                  onChange={(e) => setQuickItemName(e.target.value)}
                  required
                  placeholder="e.g. Havells 5kW 3-Phase On-Grid Solar Inverter with WiFi"
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    HSN / SAC Code
                  </label>
                  <input
                    type="text"
                    value={quickItemHsn}
                    onChange={(e) => setQuickItemHsn(e.target.value)}
                    placeholder="e.g. 850440"
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg font-mono focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Unit / UOM
                  </label>
                  <select
                    value={quickItemUnit}
                    onChange={(e) => setQuickItemUnit(e.target.value)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="Pcs">Pcs</option>
                    <option value="Sets">Sets</option>
                    <option value="Meters">Meters</option>
                    <option value="Watts">Watts</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Buy Rate (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={quickItemBuyRate}
                    onChange={(e) => setQuickItemBuyRate(Math.max(0, Number(e.target.value)))}
                    required
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg font-mono focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Sell Rate (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={quickItemSellRate}
                    onChange={(e) => setQuickItemSellRate(Math.max(0, Number(e.target.value)))}
                    required
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg font-mono focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    GST Rate (%)
                  </label>
                  <select
                    value={quickItemGst}
                    onChange={(e) => setQuickItemGst(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg font-mono focus:ring-2 focus:ring-[#0f4e56] bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  >
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                    <option value={28}>28%</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowQuickAddMasterModal(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0f4e56] hover:bg-[#005963] font-bold text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Save to Master &amp; Add to PO</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PurchaseOrderTab;
