import React, {useMemo, useState} from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  LoadingSkeleton,
  Page,
  PageTitle,
  TextField,
} from '../../components/mobile/ui';
import {
  canManageAdminModule,
  canViewAdminModule,
  inventoryUnits,
  useAdjustInventoryStockMutation,
  useCancelInventoryOrderMutation,
  useCreateInventoryItemMutation,
  useCreateInventoryOrderMutation,
  useCreateInventorySupplierMutation,
  useGetAdminSocietiesQuery,
  useGetInventoryItemsQuery,
  useGetInventoryLedgerQuery,
  useGetInventoryOrdersQuery,
  useGetInventoryStockQuery,
  useGetInventorySuppliersQuery,
  useGetMyAdminAccessQuery,
  usePlaceInventoryOrderMutation,
  useReceiveInventoryOrderMutation,
  useUpdateInventoryItemMutation,
  useUpdateInventorySupplierMutation,
} from '../../store/admin.api';
import type {
  AdminSociety,
  InventoryItem,
  InventoryLedgerEntry,
  InventoryPurchaseOrder,
  InventoryStockRow,
  InventorySupplier,
  InventoryUnit,
} from '../../store/admin.api';

type Section = 'stock' | 'orders' | 'suppliers' | 'ledger';
type ItemDraft = {
  sku: string;
  name: string;
  category: string;
  unit: InventoryUnit;
  defaultUnitCost: string;
  reorderLevel: string;
  isActive: boolean;
};
type SupplierDraft = {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
};
type OrderLineDraft = {itemId: string; quantity: string; unitCost: string};
type StockDraft = {
  itemId: string;
  type: 'Receipt' | 'Consumption' | 'Adjustment';
  quantity: string;
  unitCost: string;
  note: string;
};

const emptyItem: ItemDraft = {
  sku: '',
  name: '',
  category: '',
  unit: 'piece',
  defaultUnitCost: '0',
  reorderLevel: '0',
  isActive: true,
};
const emptySupplier: SupplierDraft = {
  name: '',
  contactName: '',
  phone: '',
  email: '',
  address: '',
  isActive: true,
};
const emptyStock: StockDraft = {
  itemId: '',
  type: 'Consumption',
  quantity: '',
  unitCost: '',
  note: '',
};
const newOrderLine = (): OrderLineDraft => ({
  itemId: '',
  quantity: '1',
  unitCost: '0',
});
const orderStatuses: Array<
  InventoryPurchaseOrder['status'] | 'All'
> = ['All', 'Draft', 'Ordered', 'PartiallyReceived', 'Received', 'Cancelled'];

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
const errorText = (error: unknown) => {
  const value = error as {data?: {message?: string}; message?: string};
  return value.data?.message || value.message || 'Inventory operation failed.';
};
const formatDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';
const itemLabel = (item: InventoryItem) => `${item.sku} · ${item.name}`;
const supplierLabel = (supplier: InventorySupplier) => supplier.name;
const relationName = (value: string | {name?: string}) =>
  typeof value === 'string' ? value : value.name || '—';
const csvValue = (value: string | number) =>
  `"${String(value).replace(/"/g, '""')}"`;

const AdminInventoryScreen = () => {
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const canView = canViewAdminModule(access, 'inventory');
  const canManage = canManageAdminModule(access, 'inventory');
  const [section, setSection] = useState<Section>('stock');
  const [societyId, setSocietyId] = useState('');
  const [search, setSearch] = useState('');
  const [orderStatus, setOrderStatus] =
    useState<InventoryPurchaseOrder['status'] | 'All'>('All');
  const [orderPage, setOrderPage] = useState(1);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerItemId, setLedgerItemId] = useState('');
  const [itemModal, setItemModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [itemDraft, setItemDraft] = useState<ItemDraft>(emptyItem);
  const [supplierModal, setSupplierModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] =
    useState<InventorySupplier | null>(null);
  const [supplierDraft, setSupplierDraft] =
    useState<SupplierDraft>(emptySupplier);
  const [stockModal, setStockModal] = useState(false);
  const [stockDraft, setStockDraft] = useState<StockDraft>(emptyStock);
  const [orderModal, setOrderModal] = useState(false);
  const [orderSupplierId, setOrderSupplierId] = useState('');
  const [expectedAt, setExpectedAt] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderLines, setOrderLines] = useState<OrderLineDraft[]>([
    newOrderLine(),
  ]);
  const [receiveTarget, setReceiveTarget] =
    useState<InventoryPurchaseOrder | null>(null);
  const [receiveQuantities, setReceiveQuantities] = useState<
    Record<string, string>
  >({});
  const [actionError, setActionError] = useState('');

  const societiesQuery = useGetAdminSocietiesQuery(undefined, {skip: !canView});
  const societies = useMemo(
    () =>
      (societiesQuery.data?.data ?? []).filter(
        society => society.status === 'VERIFIED' && society.isDeleted !== true,
      ),
    [societiesQuery.data],
  );
  const itemsQuery = useGetInventoryItemsQuery(undefined, {skip: !canView});
  const suppliersQuery = useGetInventorySuppliersQuery(undefined, {
    skip: !canView,
  });
  const stockQuery = useGetInventoryStockQuery(
    {societyId},
    {skip: !canView || !societyId},
  );
  const ordersQuery = useGetInventoryOrdersQuery(
    {
      societyId,
      ...(orderStatus !== 'All' ? {status: orderStatus} : {}),
      page: orderPage,
      limit: 20,
    },
    {skip: !canView || !societyId},
  );
  const ledgerQuery = useGetInventoryLedgerQuery(
    {
      societyId,
      ...(ledgerItemId ? {itemId: ledgerItemId} : {}),
      page: ledgerPage,
      limit: 50,
    },
    {skip: !canView || !societyId},
  );
  const [createItem, createItemState] = useCreateInventoryItemMutation();
  const [updateItem, updateItemState] = useUpdateInventoryItemMutation();
  const [createSupplier, createSupplierState] =
    useCreateInventorySupplierMutation();
  const [updateSupplier, updateSupplierState] =
    useUpdateInventorySupplierMutation();
  const [adjustStock, adjustStockState] = useAdjustInventoryStockMutation();
  const [createOrder, createOrderState] = useCreateInventoryOrderMutation();
  const [placeOrder] = usePlaceInventoryOrderMutation();
  const [receiveOrder, receiveOrderState] = useReceiveInventoryOrderMutation();
  const [cancelOrder] = useCancelInventoryOrderMutation();

  React.useEffect(() => {
    if (!societyId && societies[0]) setSocietyId(societies[0]._id);
  }, [societies, societyId]);

  const items = itemsQuery.data?.data ?? [];
  const activeItems = items.filter(item => item.isActive);
  const suppliers = suppliersQuery.data?.data ?? [];
  const activeSuppliers = suppliers.filter(supplier => supplier.isActive);
  const stock = stockQuery.data?.data;
  const stockRows = stock?.data ?? [];
  const term = search.trim().toLowerCase();
  const filteredStock = term
    ? stockRows.filter(row =>
        [row.sku, row.name, row.category].some(value =>
          value.toLowerCase().includes(term),
        ),
      )
    : stockRows;
  const orders = ordersQuery.data?.data.data ?? [];
  const ledgerEntries = ledgerQuery.data?.data.data ?? [];
  const requestError = actionError || (
    societiesQuery.isError
      ? 'Could not load societies.'
      : itemsQuery.isError || suppliersQuery.isError
      ? 'Could not load inventory catalog or suppliers.'
      : stockQuery.isError || ordersQuery.isError || ledgerQuery.isError
      ? 'Some inventory data could not be loaded. Pull down to retry.'
      : ''
  );
  const isRefreshing =
    societiesQuery.isFetching ||
    itemsQuery.isFetching ||
    suppliersQuery.isFetching ||
    stockQuery.isFetching ||
    ordersQuery.isFetching ||
    ledgerQuery.isFetching;

  const refresh = () => {
    societiesQuery.refetch();
    itemsQuery.refetch();
    suppliersQuery.refetch();
    if (societyId) {
      stockQuery.refetch();
      ordersQuery.refetch();
      ledgerQuery.refetch();
    }
  };
  const fail = (error: unknown) => setActionError(errorText(error));
  const clearError = () => setActionError('');

  const openNewItem = () => {
    clearError();
    setSelectedItem(null);
    setItemDraft(emptyItem);
    setItemModal(true);
  };
  const openEditItem = (item: InventoryItem) => {
    clearError();
    setSelectedItem(item);
    setItemDraft({
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      defaultUnitCost: String(item.defaultUnitCost),
      reorderLevel: String(item.reorderLevel),
      isActive: item.isActive,
    });
    setItemModal(true);
  };
  const saveItem = async () => {
    clearError();
    const unitCost = Number(itemDraft.defaultUnitCost);
    const reorderLevel = Number(itemDraft.reorderLevel);
    if (
      !itemDraft.sku.trim() ||
      !itemDraft.name.trim() ||
      !itemDraft.category.trim() ||
      !Number.isFinite(unitCost) ||
      unitCost < 0 ||
      !Number.isFinite(reorderLevel) ||
      reorderLevel < 0
    ) {
      setActionError('Enter an SKU, item name, category and valid cost/level.');
      return;
    }
    const payload = {
      sku: itemDraft.sku.trim(),
      name: itemDraft.name.trim(),
      category: itemDraft.category.trim(),
      unit: itemDraft.unit,
      defaultUnitCost: unitCost,
      reorderLevel,
    };
    try {
      if (selectedItem) {
        await updateItem({
          id: selectedItem._id,
          body: {...payload, isActive: itemDraft.isActive},
        }).unwrap();
      } else {
        await createItem(payload).unwrap();
      }
      setItemModal(false);
    } catch (error) {
      fail(error);
    }
  };

  const openSupplier = (supplier?: InventorySupplier) => {
    clearError();
    setSelectedSupplier(supplier ?? null);
    setSupplierDraft(
      supplier
        ? {
            name: supplier.name,
            contactName: supplier.contactName || '',
            phone: supplier.phone || '',
            email: supplier.email || '',
            address: supplier.address || '',
            isActive: supplier.isActive,
          }
        : emptySupplier,
    );
    setSupplierModal(true);
  };
  const saveSupplier = async () => {
    clearError();
    if (!supplierDraft.name.trim()) {
      setActionError('Supplier name is required.');
      return;
    }
    const payload = {
      name: supplierDraft.name.trim(),
      contactName: supplierDraft.contactName.trim(),
      phone: supplierDraft.phone.trim(),
      email: supplierDraft.email.trim(),
      address: supplierDraft.address.trim(),
    };
    try {
      if (selectedSupplier) {
        await updateSupplier({
          id: selectedSupplier._id,
          body: {...payload, isActive: supplierDraft.isActive},
        }).unwrap();
      } else {
        await createSupplier(payload).unwrap();
      }
      setSupplierModal(false);
    } catch (error) {
      fail(error);
    }
  };

  const saveStock = async () => {
    clearError();
    const quantity = Number(stockDraft.quantity);
    const unitCost = stockDraft.unitCost ? Number(stockDraft.unitCost) : undefined;
    if (
      !societyId ||
      !stockDraft.itemId ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      (unitCost !== undefined && (!Number.isFinite(unitCost) || unitCost < 0))
    ) {
      setActionError('Choose an item and enter a valid positive quantity.');
      return;
    }
    try {
      await adjustStock({
        societyId,
        itemId: stockDraft.itemId,
        type: stockDraft.type,
        quantity,
        ...(unitCost !== undefined ? {unitCost} : {}),
        note: stockDraft.note.trim(),
      }).unwrap();
      setStockModal(false);
      setStockDraft(emptyStock);
    } catch (error) {
      fail(error);
    }
  };

  const setOrderLine = (index: number, patch: Partial<OrderLineDraft>) =>
    setOrderLines(current =>
      current.map((line, lineIndex) =>
        lineIndex === index ? {...line, ...patch} : line,
      ),
    );
  const openNewOrder = () => {
    clearError();
    setOrderSupplierId(activeSuppliers[0]?._id ?? '');
    setExpectedAt('');
    setOrderNotes('');
    setOrderLines([newOrderLine()]);
    setOrderModal(true);
  };
  const saveOrder = async () => {
    clearError();
    const lines = orderLines.map(line => ({
      itemId: line.itemId,
      quantity: Number(line.quantity),
      unitCost: Number(line.unitCost),
    }));
    if (
      !societyId ||
      !orderSupplierId ||
      lines.some(
        line =>
          !line.itemId ||
          !Number.isFinite(line.quantity) ||
          line.quantity <= 0 ||
          !Number.isFinite(line.unitCost) ||
          line.unitCost < 0,
      )
    ) {
      setActionError('Choose a supplier and valid item quantities and costs.');
      return;
    }
    try {
      await createOrder({
        societyId,
        supplierId: orderSupplierId,
        ...(expectedAt ? {expectedAt} : {}),
        notes: orderNotes.trim(),
        lines,
      }).unwrap();
      setOrderModal(false);
    } catch (error) {
      fail(error);
    }
  };
  const openReceive = (order: InventoryPurchaseOrder) => {
    clearError();
    setReceiveTarget(order);
    setReceiveQuantities(
      Object.fromEntries(
        order.lines
          .filter(line => line.orderedQuantity > line.receivedQuantity)
          .map(line => [
            line.itemId,
            String(line.orderedQuantity - line.receivedQuantity),
          ]),
      ),
    );
  };
  const receive = async () => {
    clearError();
    if (!receiveTarget) return;
    const lines = receiveTarget.lines
      .map(line => ({
        itemId: line.itemId,
        quantity: Number(receiveQuantities[line.itemId] || 0),
      }))
      .filter(line => Number.isFinite(line.quantity) && line.quantity > 0);
    if (!lines.length) {
      setActionError('Enter at least one received quantity.');
      return;
    }
    try {
      await receiveOrder({id: receiveTarget._id, lines}).unwrap();
      setReceiveTarget(null);
    } catch (error) {
      fail(error);
    }
  };
  const runOrderAction = async (
    action: 'place' | 'cancel',
    orderId: string,
  ) => {
    clearError();
    try {
      if (action === 'place') await placeOrder(orderId).unwrap();
      else await cancelOrder(orderId).unwrap();
    } catch (error) {
      fail(error);
    }
  };

  const shareCsv = async (filename: string, rows: Array<Array<string | number>>) => {
    try {
      await Share.share({
        title: filename,
        message: rows.map(row => row.map(csvValue).join(',')).join('\n'),
      });
    } catch (error) {
      fail(error);
    }
  };
  const exportStock = async () => {
    if (!stock) return;
    await shareCsv(`inventory-stock-${societyId}.csv`, [
      ['SKU', 'Item', 'Category', 'Quantity', 'Unit', 'Reorder level', 'Average cost', 'Stock value', 'Status'],
      ...stockRows.map(row => [
        row.sku,
        row.name,
        row.category,
        row.quantity,
        row.unit,
        row.reorderLevel,
        row.averageUnitCost,
        row.stockValue,
        row.lowStock ? 'Low stock' : row.isActive ? 'In stock' : 'Inactive',
      ]),
    ]);
  };
  const exportLedger = async () =>
    await shareCsv(`inventory-ledger-page-${ledgerPage}.csv`, [
      ['Date', 'Item', 'Transaction', 'Quantity change', 'Before', 'After', 'Unit cost', 'Note'],
      ...ledgerEntries.map(entry => [
        entry.createdAt,
        typeof entry.itemId === 'string'
          ? entry.itemId
          : `${entry.itemId.sku ?? ''} ${entry.itemId.name ?? ''}`,
        entry.type,
        entry.quantityDelta,
        entry.quantityBefore,
        entry.quantityAfter,
        entry.unitCost,
        entry.note ?? '',
      ]),
    ]);

  if (accessQuery.isLoading) {
    return (
      <Page>
        <PageTitle title="Inventory Management" />
        <LoadingSkeleton rows={3} />
      </Page>
    );
  }
  if (accessQuery.isError) {
    return (
      <Page>
        <PageTitle title="Inventory Management" />
        <InfoMessage text="Administrator access could not be verified." variant="error" />
        <ActionButton
          title="Retry"
          variant="secondary"
          onPress={() => accessQuery.refetch()}
        />
      </Page>
    );
  }
  if (!canView) {
    return (
      <Page>
        <PageTitle title="Inventory Management" />
        <InfoMessage text="Your administrator role does not have permission to view inventory." />
      </Page>
    );
  }

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={refresh}
          tintColor={colors.primary}
        />
      }>
      <PageTitle
        title="Inventory Management"
        subtitle="Society-wise consumables, stock movements, suppliers and procurement."
      />
      {requestError ? (
        <InfoMessage text={requestError} variant="error" />
      ) : null}
      <Card style={styles.locationCard}>
        <Text style={styles.label}>Stock location</Text>
        <View style={styles.choiceRow}>
          {societies.map((society: AdminSociety) => (
            <Choice
              key={society._id}
              label={society.name}
              selected={societyId === society._id}
              onPress={() => {
                setSocietyId(society._id);
                setOrderPage(1);
                setLedgerPage(1);
              }}
            />
          ))}
        </View>
        {!societies.length && !societiesQuery.isLoading ? (
          <Text style={styles.hint}>
            Verify a society before managing its inventory.
          </Text>
        ) : null}
      </Card>
      {stock ? (
        <View style={styles.metrics}>
          <Metric label="Active items" value={stock.summary.itemCount} />
          <Metric label="Low stock" value={stock.summary.lowStockCount} />
          <Metric
            label="Stock value"
            value={money(stock.summary.totalStockValue)}
          />
        </View>
      ) : null}
      {stock?.summary.lowStockCount ? (
        <InfoMessage
          text={`${stock.summary.lowStockCount} item(s) are at or below reorder level.`}
        />
      ) : null}
      <View style={styles.tabs}>
        {(
          [
            ['stock', 'Stock & Items'],
            ['orders', 'Purchase Orders'],
            ['suppliers', 'Suppliers'],
            ['ledger', 'Stock Ledger'],
          ] as const
        ).map(([key, label]) => (
          <Choice
            key={key}
            label={label}
            selected={section === key}
            onPress={() => {
              setSection(key);
              clearError();
            }}
          />
        ))}
      </View>
      {section === 'stock' ? (
        <StockSection
          rows={filteredStock}
          activeItems={activeItems}
          search={search}
          setSearch={setSearch}
          canManage={canManage}
          onCreateItem={openNewItem}
          onEditItem={openEditItem}
          onAdjust={() => {
            clearError();
            setStockDraft({...emptyStock, itemId: activeItems[0]?._id ?? ''});
            setStockModal(true);
          }}
          onExport={exportStock}
        />
      ) : section === 'orders' ? (
        <OrdersSection
          orders={orders}
          status={orderStatus}
          setStatus={value => {
            setOrderStatus(value);
            setOrderPage(1);
          }}
          canManage={canManage}
          onCreate={openNewOrder}
          onPlace={id => runOrderAction('place', id)}
          onCancel={id => runOrderAction('cancel', id)}
          onReceive={openReceive}
          page={orderPage}
          totalPages={ordersQuery.data?.data.meta.totalPages ?? 1}
          onPageChange={setOrderPage}
          isLoading={ordersQuery.isLoading}
        />
      ) : section === 'suppliers' ? (
        <SuppliersSection
          suppliers={suppliers}
          canManage={canManage}
          onCreate={() => openSupplier()}
          onEdit={supplier => openSupplier(supplier)}
        />
      ) : (
        <LedgerSection
          rows={ledgerEntries}
          items={items}
          selectedItem={ledgerItemId}
          setSelectedItem={value => {
            setLedgerItemId(value);
            setLedgerPage(1);
          }}
          page={ledgerPage}
          totalPages={ledgerQuery.data?.data.meta.totalPages ?? 1}
          onPageChange={setLedgerPage}
          onExport={exportLedger}
        />
      )}

      <FormModal
        visible={itemModal}
        title={selectedItem ? 'Edit inventory item' : 'Add inventory item'}
        onClose={() => setItemModal(false)}
        onSave={saveItem}
        saving={createItemState.isLoading || updateItemState.isLoading}>
        <TextField
          accessibilityLabel="SKU"
          placeholder="SKU"
          value={itemDraft.sku}
          onChangeText={value => setItemDraft(old => ({...old, sku: value}))}
          autoCapitalize="characters"
        />
        <TextField
          accessibilityLabel="Item name"
          placeholder="Item name"
          value={itemDraft.name}
          onChangeText={value => setItemDraft(old => ({...old, name: value}))}
        />
        <TextField
          accessibilityLabel="Category"
          placeholder="Category"
          value={itemDraft.category}
          onChangeText={value =>
            setItemDraft(old => ({...old, category: value}))
          }
        />
        <Text style={styles.label}>Unit</Text>
        <View style={styles.choiceRow}>
          {inventoryUnits.map(unit => (
            <Choice
              key={unit}
              label={unit}
              selected={itemDraft.unit === unit}
              onPress={() => setItemDraft(old => ({...old, unit}))}
            />
          ))}
        </View>
        <TextField
          accessibilityLabel="Default unit cost"
          placeholder="Default unit cost"
          value={itemDraft.defaultUnitCost}
          onChangeText={value =>
            setItemDraft(old => ({...old, defaultUnitCost: value}))
          }
          keyboardType="decimal-pad"
        />
        <TextField
          accessibilityLabel="Reorder level"
          placeholder="Reorder level"
          value={itemDraft.reorderLevel}
          onChangeText={value =>
            setItemDraft(old => ({...old, reorderLevel: value}))
          }
          keyboardType="decimal-pad"
        />
        {selectedItem ? (
          <Choice
            label={itemDraft.isActive ? 'Active' : 'Inactive'}
            selected={itemDraft.isActive}
            onPress={() =>
              setItemDraft(old => ({...old, isActive: !old.isActive}))
            }
          />
        ) : null}
      </FormModal>

      <FormModal
        visible={supplierModal}
        title={selectedSupplier ? 'Edit supplier' : 'Add supplier'}
        onClose={() => setSupplierModal(false)}
        onSave={saveSupplier}
        saving={createSupplierState.isLoading || updateSupplierState.isLoading}>
        <TextField
          accessibilityLabel="Supplier name"
          placeholder="Supplier name"
          value={supplierDraft.name}
          onChangeText={value =>
            setSupplierDraft(old => ({...old, name: value}))
          }
        />
        <TextField
          accessibilityLabel="Contact name"
          placeholder="Contact name"
          value={supplierDraft.contactName}
          onChangeText={value =>
            setSupplierDraft(old => ({...old, contactName: value}))
          }
        />
        <TextField
          accessibilityLabel="Phone"
          placeholder="Phone"
          value={supplierDraft.phone}
          onChangeText={value =>
            setSupplierDraft(old => ({...old, phone: value}))
          }
          keyboardType="phone-pad"
        />
        <TextField
          accessibilityLabel="Email"
          placeholder="Email"
          value={supplierDraft.email}
          onChangeText={value =>
            setSupplierDraft(old => ({...old, email: value}))
          }
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          accessibilityLabel="Address"
          placeholder="Address"
          value={supplierDraft.address}
          onChangeText={value =>
            setSupplierDraft(old => ({...old, address: value}))
          }
          multiline
        />
        {selectedSupplier ? (
          <Choice
            label={supplierDraft.isActive ? 'Active' : 'Inactive'}
            selected={supplierDraft.isActive}
            onPress={() =>
              setSupplierDraft(old => ({...old, isActive: !old.isActive}))
            }
          />
        ) : null}
      </FormModal>

      <FormModal
        visible={stockModal}
        title="Record stock movement"
        onClose={() => setStockModal(false)}
        onSave={saveStock}
        saving={adjustStockState.isLoading}>
        <Text style={styles.label}>Item</Text>
        <View style={styles.choiceRow}>
          {activeItems.map(item => (
            <Choice
              key={item._id}
              label={itemLabel(item)}
              selected={stockDraft.itemId === item._id}
              onPress={() =>
                setStockDraft(old => ({...old, itemId: item._id}))
              }
            />
          ))}
        </View>
        <Text style={styles.label}>Movement</Text>
        <View style={styles.choiceRow}>
          {(['Receipt', 'Consumption', 'Adjustment'] as const).map(type => (
            <Choice
              key={type}
              label={type}
              selected={stockDraft.type === type}
              onPress={() => setStockDraft(old => ({...old, type}))}
            />
          ))}
        </View>
        <TextField
          accessibilityLabel="Quantity"
          placeholder="Quantity"
          value={stockDraft.quantity}
          onChangeText={value =>
            setStockDraft(old => ({...old, quantity: value}))
          }
          keyboardType="decimal-pad"
        />
        <TextField
          accessibilityLabel="Unit cost"
          placeholder="Unit cost (optional)"
          value={stockDraft.unitCost}
          onChangeText={value =>
            setStockDraft(old => ({...old, unitCost: value}))
          }
          keyboardType="decimal-pad"
        />
        <TextField
          accessibilityLabel="Stock note"
          placeholder="Note"
          value={stockDraft.note}
          onChangeText={value => setStockDraft(old => ({...old, note: value}))}
          multiline
        />
      </FormModal>

      <FormModal
        visible={orderModal}
        title="Create purchase order"
        onClose={() => setOrderModal(false)}
        onSave={saveOrder}
        saving={createOrderState.isLoading}>
        <Text style={styles.label}>Supplier</Text>
        <View style={styles.choiceRow}>
          {activeSuppliers.map(supplier => (
            <Choice
              key={supplier._id}
              label={supplierLabel(supplier)}
              selected={orderSupplierId === supplier._id}
              onPress={() => setOrderSupplierId(supplier._id)}
            />
          ))}
        </View>
        <TextField
          accessibilityLabel="Expected date"
          placeholder="Expected date (YYYY-MM-DD, optional)"
          value={expectedAt}
          onChangeText={setExpectedAt}
        />
        <TextField
          accessibilityLabel="Order notes"
          placeholder="Order notes"
          value={orderNotes}
          onChangeText={setOrderNotes}
          multiline
        />
        {orderLines.map((line, index) => (
          <Card key={`line-${index}`} style={styles.lineCard}>
            <Text style={styles.label}>Item {index + 1}</Text>
            <View style={styles.choiceRow}>
              {activeItems.map(item => (
                <Choice
                  key={item._id}
                  label={itemLabel(item)}
                  selected={line.itemId === item._id}
                  onPress={() => setOrderLine(index, {itemId: item._id})}
                />
              ))}
            </View>
            <TextField
              accessibilityLabel={`Quantity for item ${index + 1}`}
              placeholder="Quantity"
              value={line.quantity}
              onChangeText={value => setOrderLine(index, {quantity: value})}
              keyboardType="decimal-pad"
            />
            <TextField
              accessibilityLabel={`Unit cost for item ${index + 1}`}
              placeholder="Unit cost"
              value={line.unitCost}
              onChangeText={value => setOrderLine(index, {unitCost: value})}
              keyboardType="decimal-pad"
            />
            {orderLines.length > 1 ? (
              <ActionButton
                title="Remove item"
                variant="secondary"
                onPress={() =>
                  setOrderLines(current =>
                    current.filter((_, lineIndex) => lineIndex !== index),
                  )
                }
              />
            ) : null}
          </Card>
        ))}
        <ActionButton
          title="Add another item"
          variant="secondary"
          onPress={() => setOrderLines(current => [...current, newOrderLine()])}
        />
      </FormModal>

      <FormModal
        visible={Boolean(receiveTarget)}
        title="Receive purchase order"
        onClose={() => setReceiveTarget(null)}
        onSave={receive}
        saving={receiveOrderState.isLoading}>
        {receiveTarget?.lines
          .filter(line => line.orderedQuantity > line.receivedQuantity)
          .map(line => (
            <View key={line.itemId} style={styles.receiveRow}>
              <View style={styles.lineCopy}>
                <Text style={styles.itemName}>{line.itemNameSnapshot}</Text>
                <Text style={styles.hint}>
                  Ordered {line.orderedQuantity} · received {line.receivedQuantity}
                </Text>
              </View>
              <TextField
                accessibilityLabel={`Received quantity for ${line.itemNameSnapshot}`}
                value={receiveQuantities[line.itemId] ?? ''}
                onChangeText={value =>
                  setReceiveQuantities(current => ({
                    ...current,
                    [line.itemId]: value,
                  }))
                }
                keyboardType="decimal-pad"
                style={styles.quantityInput}
              />
            </View>
          ))}
      </FormModal>
    </Page>
  );
};

const StockSection = ({
  rows,
  activeItems,
  search,
  setSearch,
  canManage,
  onCreateItem,
  onEditItem,
  onAdjust,
  onExport,
}: {
  rows: InventoryStockRow[];
  activeItems: InventoryItem[];
  search: string;
  setSearch: (value: string) => void;
  canManage: boolean;
  onCreateItem: () => void;
  onEditItem: (item: InventoryItem) => void;
  onAdjust: () => void;
  onExport: () => void;
}) => (
  <>
    <View style={styles.actionRow}>
      {canManage ? (
        <>
          <ActionButton title="Add item" onPress={onCreateItem} />
          <ActionButton
            title="Record stock"
            variant="secondary"
            onPress={onAdjust}
            disabled={!activeItems.length}
          />
        </>
      ) : null}
      <ActionButton title="Share CSV" variant="secondary" onPress={onExport} />
    </View>
    <TextField
      value={search}
      onChangeText={setSearch}
      placeholder="Search SKU, item or category"
      accessibilityLabel="Search inventory stock"
    />
    {rows.length ? (
      rows.map(row => (
        <Pressable
          key={row.itemId}
          accessibilityRole={canManage ? 'button' : undefined}
          onPress={canManage ? () => onEditItem(row) : undefined}>
          <Card style={styles.dataCard}>
            <View style={styles.dataHeader}>
              <View style={styles.lineCopy}>
                <Text style={styles.itemName}>{row.name}</Text>
                <Text style={styles.hint}>
                  {row.sku} · {row.category} · {row.unit}
                </Text>
              </View>
              <Text
                style={[
                  styles.stockBadge,
                  row.lowStock ? styles.lowStock : styles.inStock,
                ]}>
                {row.lowStock ? 'Low stock' : row.isActive ? 'In stock' : 'Inactive'}
              </Text>
            </View>
            <View style={styles.metricsLine}>
              <Metric label="Quantity" value={`${row.quantity} ${row.unit}`} />
              <Metric label="Reorder at" value={row.reorderLevel} />
              <Metric label="Stock value" value={money(row.stockValue)} />
            </View>
          </Card>
        </Pressable>
      ))
    ) : (
      <Card style={styles.emptyCard}>
        <Text style={styles.itemName}>No stock items for this location</Text>
        <Text style={styles.hint}>
          Add an inventory item and record its opening stock.
        </Text>
      </Card>
    )}
  </>
);

const OrdersSection = ({
  orders,
  status,
  setStatus,
  canManage,
  onCreate,
  onPlace,
  onCancel,
  onReceive,
  page,
  totalPages,
  onPageChange,
  isLoading,
}: {
  orders: InventoryPurchaseOrder[];
  status: InventoryPurchaseOrder['status'] | 'All';
  setStatus: (value: InventoryPurchaseOrder['status'] | 'All') => void;
  canManage: boolean;
  onCreate: () => void;
  onPlace: (id: string) => void;
  onCancel: (id: string) => void;
  onReceive: (order: InventoryPurchaseOrder) => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  isLoading: boolean;
}) => (
  <>
    <View style={styles.choiceRow}>
      {orderStatuses.map(value => (
        <Choice
          key={value}
          label={value}
          selected={status === value}
          onPress={() => setStatus(value)}
        />
      ))}
    </View>
    {canManage ? (
      <ActionButton title="Create order" onPress={onCreate} />
    ) : null}
    {isLoading ? <LoadingSkeleton rows={2} /> : null}
    {orders.map(order => (
      <Card key={order._id} style={styles.dataCard}>
        <View style={styles.dataHeader}>
          <View style={styles.lineCopy}>
            <Text style={styles.itemName}>{order.orderNumber}</Text>
            <Text style={styles.hint}>
              {relationName(order.supplierId)} · {formatDate(order.createdAt)}
            </Text>
          </View>
          <Text style={styles.stockBadge}>{order.status}</Text>
        </View>
        <Text style={styles.hint}>
          {relationName(order.societyId)} · {order.lines.length} line(s)
        </Text>
        {order.lines.map(line => (
          <Text key={line._id} style={styles.lineText}>
            {line.itemNameSnapshot}: {line.receivedQuantity}/{line.orderedQuantity}{' '}
            {line.unitSnapshot} · {money(line.unitCost)} each
          </Text>
        ))}
        {order.expectedAt ? (
          <Text style={styles.hint}>Expected {formatDate(order.expectedAt)}</Text>
        ) : null}
        {canManage ? (
          <View style={styles.actionRow}>
            {order.status === 'Draft' ? (
              <ActionButton
                title="Place order"
                onPress={() => onPlace(order._id)}
              />
            ) : null}
            {['Ordered', 'PartiallyReceived'].includes(order.status) ? (
              <ActionButton
                title="Receive stock"
                onPress={() => onReceive(order)}
              />
            ) : null}
            {['Draft', 'Ordered', 'PartiallyReceived'].includes(order.status) ? (
              <ActionButton
                title="Cancel"
                variant="secondary"
                onPress={() => onCancel(order._id)}
              />
            ) : null}
          </View>
        ) : null}
      </Card>
    ))}
    {!isLoading && !orders.length ? (
      <Card style={styles.emptyCard}>
        <Text style={styles.itemName}>No purchase orders</Text>
      </Card>
    ) : null}
    <Pager page={page} totalPages={totalPages} onChange={onPageChange} />
  </>
);

const SuppliersSection = ({
  suppliers,
  canManage,
  onCreate,
  onEdit,
}: {
  suppliers: InventorySupplier[];
  canManage: boolean;
  onCreate: () => void;
  onEdit: (supplier: InventorySupplier) => void;
}) => (
  <>
    {canManage ? (
      <ActionButton title="Add supplier" onPress={onCreate} />
    ) : null}
    {suppliers.map(supplier => (
      <Pressable
        key={supplier._id}
        accessibilityRole={canManage ? 'button' : undefined}
        onPress={canManage ? () => onEdit(supplier) : undefined}>
        <Card style={styles.dataCard}>
          <View style={styles.dataHeader}>
            <Text style={styles.itemName}>{supplier.name}</Text>
            <Text style={styles.stockBadge}>
              {supplier.isActive ? 'Active' : 'Inactive'}
            </Text>
          </View>
          {supplier.contactName ? (
            <Text style={styles.hint}>{supplier.contactName}</Text>
          ) : null}
          {supplier.phone ? (
            <Text style={styles.hint}>{supplier.phone}</Text>
          ) : null}
          {supplier.email ? (
            <Text style={styles.hint}>{supplier.email}</Text>
          ) : null}
          {supplier.address ? (
            <Text style={styles.hint}>{supplier.address}</Text>
          ) : null}
        </Card>
      </Pressable>
    ))}
    {!suppliers.length ? (
      <Card style={styles.emptyCard}>
        <Text style={styles.itemName}>No suppliers configured</Text>
      </Card>
    ) : null}
  </>
);

const LedgerSection = ({
  rows,
  items,
  selectedItem,
  setSelectedItem,
  page,
  totalPages,
  onPageChange,
  onExport,
}: {
  rows: InventoryLedgerEntry[];
  items: InventoryItem[];
  selectedItem: string;
  setSelectedItem: (value: string) => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onExport: () => void;
}) => (
  <>
    <View style={styles.actionRow}>
      <ActionButton title="Share page CSV" variant="secondary" onPress={onExport} />
      <ActionButton
        title={selectedItem ? 'Clear item filter' : 'Filter by item'}
        variant="secondary"
        onPress={() =>
          setSelectedItem(
            selectedItem
              ? ''
              : items[0]?._id || '',
          )
        }
        disabled={!items.length}
      />
    </View>
    <View style={styles.choiceRow}>
      {items.map(item => (
        <Choice
          key={item._id}
          label={item.name}
          selected={selectedItem === item._id}
          onPress={() => setSelectedItem(selectedItem === item._id ? '' : item._id)}
        />
      ))}
    </View>
    {rows.map(entry => (
      <Card key={entry._id} style={styles.dataCard}>
        <View style={styles.dataHeader}>
          <Text style={styles.itemName}>
            {typeof entry.itemId === 'string'
              ? entry.itemId
              : `${entry.itemId.sku || ''} ${entry.itemId.name || ''}`}
          </Text>
          <Text style={styles.stockBadge}>{entry.type}</Text>
        </View>
        <Text style={styles.hint}>
          {formatDate(entry.createdAt)} · {entry.quantityBefore} →{' '}
          {entry.quantityAfter}
        </Text>
        <Text style={styles.lineText}>
          Change {entry.quantityDelta} · Unit cost {money(entry.unitCost)}
        </Text>
        {entry.note ? <Text style={styles.hint}>{entry.note}</Text> : null}
        {entry.performedBy ? (
          <Text style={styles.hint}>
            By {typeof entry.performedBy === 'string' ? entry.performedBy : entry.performedBy.name}
          </Text>
        ) : null}
      </Card>
    ))}
    {!rows.length ? (
      <Card style={styles.emptyCard}>
        <Text style={styles.itemName}>No stock ledger entries</Text>
      </Card>
    ) : null}
    <Pager page={page} totalPages={totalPages} onChange={onPageChange} />
  </>
);

const Metric = ({label, value}: {label: string; value: string | number}) => (
  <View style={styles.metric}>
    <Text style={styles.hint}>{label}</Text>
    <Text style={styles.metricValue}>{value}</Text>
  </View>
);

const Choice = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{selected}}
    onPress={onPress}
    style={[styles.choice, selected && styles.choiceSelected]}>
    <Text
      style={[styles.choiceText, selected && styles.choiceTextSelected]}
      numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);

const Pager = ({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (value: number) => void;
}) => (
  <View style={styles.pager}>
    <ActionButton
      title="Previous"
      variant="secondary"
      disabled={page <= 1}
      onPress={() => onChange(page - 1)}
    />
    <Text style={styles.hint}>
      {page} / {Math.max(totalPages, 1)}
    </Text>
    <ActionButton
      title="Next"
      variant="secondary"
      disabled={page >= totalPages}
      onPress={() => onChange(page + 1)}
    />
  </View>
);

const FormModal = ({
  visible,
  title,
  onClose,
  onSave,
  saving,
  children,
}: React.PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
}>) => (
  <Modal
    visible={visible}
    transparent
    animationType="slide"
    onRequestClose={onClose}>
    <View style={styles.modalBackdrop}>
      <View style={styles.modalCard}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close form"
            onPress={onClose}
            style={styles.closeButton}>
            <Feather name="x" size={19} color={colors.ink} />
          </Pressable>
        </View>
        <ScrollView
          style={styles.modalScroll}
          contentContainerStyle={styles.modalFields}
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        <ActionButton
          title={saving ? 'Saving…' : 'Save'}
          onPress={onSave}
          disabled={saving}
        />
        <ActionButton
          title="Cancel"
          variant="secondary"
          onPress={onClose}
          disabled={saving}
        />
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  locationCard: {gap: 10},
  label: {fontSize: 12, fontWeight: '700', color: colors.muted},
  hint: {fontSize: 11, lineHeight: 16, color: colors.muted},
  metrics: {flexDirection: 'row', gap: 7},
  metricsLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  metric: {
    minWidth: '30%',
    flex: 1,
    gap: 4,
    padding: 10,
    borderRadius: 13,
    backgroundColor: colors.canvas,
  },
  metricValue: {fontSize: 15, fontWeight: '900', color: colors.ink},
  tabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
  choice: {
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  choiceSelected: {borderColor: colors.primary, backgroundColor: colors.paleBlue},
  choiceText: {fontSize: 11, fontWeight: '700', color: colors.muted},
  choiceTextSelected: {color: colors.primaryDark},
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  dataCard: {gap: 10, borderRadius: 16},
  dataHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  lineCopy: {flex: 1, gap: 3},
  itemName: {fontSize: 14, fontWeight: '800', color: colors.ink},
  stockBadge: {fontSize: 10, fontWeight: '800', color: colors.primaryDark},
  lowStock: {color: '#A65312'},
  inStock: {color: colors.success},
  lineText: {fontSize: 12, lineHeight: 17, color: colors.ink},
  emptyCard: {alignItems: 'center', gap: 8, paddingVertical: 22},
  pager: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  lineCard: {gap: 10},
  receiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  quantityInput: {width: 90},
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  modalCard: {
    maxHeight: '90%',
    gap: 12,
    padding: 20,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.white,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {flex: 1, fontSize: 18, fontWeight: '800', color: colors.ink},
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.canvas,
  },
  modalScroll: {flexGrow: 0},
  modalFields: {gap: 11, paddingBottom: 8},
});

export default AdminInventoryScreen;
