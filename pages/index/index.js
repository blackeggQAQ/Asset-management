// pages/index/index.js
const {
  CATEGORIES,
  CONSUMABLE_ICONS,
  formatDate,
  formatMoney,
  calculateAssetStats,
  calculateConsumableStats,
  normalizeAssetFlags,
  getCategoryInfo
} = require('../../utils/util');

const SORT_OPTIONS = [
  { key: 'date_desc', label: '最新购买' },
  { key: 'daily_desc', label: '日均最高' },
  { key: 'price_desc', label: '金额最高' },
  { key: 'days_desc', label: '使用最久' }
];

Page({
  data: {
    categories: [
      { id: 'all', name: '全部', icon: '📋' },
      { id: 'consumable', name: '消耗品', icon: '🧴' },
      ...CATEGORIES
    ],
    activeCategory: 'all',
    sortOptions: SORT_OPTIONS,
    sortIndex: 0,
    rawItems: [],
    displayAssets: [],
    summary: {
      totalAmount: '0.00',
      totalDailyCost: '0.00',
      count: 0
    },
    // 消耗品弹窗与拖拽状态
    consumableIcons: CONSUMABLE_ICONS,
    today: '',
    draggingId: '',
    draggingPercent: 0,
    showConsumableModal: false,
    showFinishedModal: false,
    showRestoreModal: false,
    finishedId: '',
    finishedName: '',
    isEditConsumable: false,
    editConsumableId: '',
    conDragging: false,
    conDraggingPercent: 0,
    conUsedPercent: 0,
    conForm: {
      name: '',
      icon: '🧴',
      price: '',
      totalQty: '100',
      usedQty: '0',
      unit: '次',
      purchaseDate: ''
    }
  },

  onShow() {
    this.setData({ today: formatDate(new Date()) });
    this.loadAssets();
    // 创建/编辑消耗品时进度拉到100%但未标记用光：回主界面弹窗确认
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];
    const pending = raw.find((i) => !i.finished && (Number(i.totalQty) || 0) > 0 && (Number(i.usedQty) || 0) >= (Number(i.totalQty) || 0));
    if (pending && !this.data.showFinishedModal) {
      this.setData({ showFinishedModal: true, finishedId: pending.id, finishedName: pending.name || '该消耗品' });
    }
  },

  onPullDownRefresh() {
    this.loadAssets();
    wx.stopPullDownRefresh();
  },

  loadAssets() {
    const storedAssets = wx.getStorageSync('assets');
    const rawAssets = Array.isArray(storedAssets) ? storedAssets : [];
    const storedConsumables = wx.getStorageSync('consumables');
    const rawConsumables = Array.isArray(storedConsumables) ? storedConsumables : [];
    const now = new Date();

    const enrichedAssets = rawAssets.map((item) => {
      const stats = calculateAssetStats(item, now);
      const flags = normalizeAssetFlags(item);
      const catInfo = getCategoryInfo(item.category);
      return {
        ...item,
        ...stats,
        ...flags,
        itemType: 'asset',
        iconType: item.iconType || 'emoji',
        icon: item.icon || catInfo.icon,
        hasIncome: (Number(item.income) || 0) > 0,
        categoryName: catInfo.name,
        categoryIcon: catInfo.icon,
        categoryColor: catInfo.color
      };
    });

    const enrichedConsumables = rawConsumables.map((item) => {
      const stats = calculateConsumableStats(item, now);
      const price = Math.max(0, Number(item.price) || 0);
      return {
        ...item,
        ...stats,
        itemType: 'consumable',
        category: 'consumable',
        totalPrice: price,
        includeInTotal: true,
        includeInDaily: true,
        unit: item.unit || '次'
      };
    });

    this.setData({ rawItems: [...enrichedAssets, ...enrichedConsumables] }, () => {
      this.applyFilterAndSort();
    });
  },

  applyFilterAndSort() {
    const { rawItems, activeCategory, sortOptions, sortIndex } = this.data;

    const filtered =
      activeCategory === 'all'
        ? [...rawItems]
        : rawItems.filter((item) => item.category === activeCategory);

    const sortKey = sortOptions[sortIndex].key;
    filtered.sort((a, b) => {
      if (sortKey === 'daily_desc') return b.dailyCost - a.dailyCost;
      if (sortKey === 'price_desc') return (b.totalPrice || 0) - (a.totalPrice || 0);
      if (sortKey === 'days_desc') return b.daysUsed - a.daysUsed;
      // 默认按购买日期倒序
      return (b.purchaseDate || '').localeCompare(a.purchaseDate || '');
    });

    // 已用完的消耗品置底
    filtered.sort((a, b) => ((a.finished || a.isSold || a.isRetired) ? 1 : 0) - ((b.finished || b.isSold || b.isRetired) ? 1 : 0));

    let totalAmount = 0;
    let totalDailyCost = 0;
    filtered.forEach((item) => {
      if (item.includeInTotal) {
        totalAmount += Math.max(0, item.totalPrice || 0);
      }
      if (item.includeInDaily) {
        totalDailyCost += item.dailyCost || 0;
      }
    });

    this.setData({
      displayAssets: filtered,
      summary: {
        totalAmount: formatMoney(totalAmount),
        totalDailyCost: formatMoney(totalDailyCost),
        count: filtered.length
      }
    });
  },

  onSelectCategory(e) {
    const { id } = e.currentTarget.dataset;
    this.setData({ activeCategory: id }, () => {
      this.applyFilterAndSort();
    });
  },

  onSortChange(e) {
    const sortIndex = Number(e.detail.value);
    this.setData({ sortIndex }, () => {
      this.applyFilterAndSort();
    });
  },

  onAddAsset() {
    wx.navigateTo({
      url: '/pages/add/add'
    });
  },

  onOpenTrend() {
    wx.navigateTo({
      url: '/pages/trend/trend'
    });
  },

  onOpenConsumable() {
    wx.navigateTo({
      url: '/pages/consumable/consumable'
    });
  },

  onEditAsset(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/add/add?id=${encodeURIComponent(id)}`
    });
  },

  // 消耗品快捷操作与弹窗
  onStopPropagation() {},

  confirmFinished(id) {
    const target = this.data.displayAssets.find((item) => item.id === id);
    this.setData({
      showFinishedModal: true,
      finishedId: id,
      finishedName: target ? target.name : '该消耗品'
    });
  },

  onFinishedYes() {
    const id = this.data.finishedId;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];
    const item = raw.find((i) => i.id === id);
    const rest = raw.filter((i) => i.id !== id);
    const next = item
      ? [...rest, { ...item, usedQty: Math.max(1, Number(item.totalQty) || 1), finished: true, finishedAt: Date.now(), updatedAt: Date.now() }]
      : raw;
    wx.setStorageSync('consumables', next);
    this.setData({ showFinishedModal: false }, () => this.loadAssets());
  },

  onFinishedNo() {
    const id = this.data.finishedId;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];
    const next = raw.map((item) => {
      if (item.id !== id) return item;
      const totalQty = Math.max(1, Number(item.totalQty) || 1);
      const used99 = Math.max(0, Math.min(totalQty - 1, Math.floor(totalQty * 0.99)));
      return { ...item, usedQty: used99, finished: false, updatedAt: Date.now() };
    });
    wx.setStorageSync('consumables', next);
    this.setData({ showFinishedModal: false }, () => this.loadAssets());
  },

  onQuickAdjust(e) {
    const { id, delta } = e.currentTarget.dataset;
    const step = Number(delta) || 0;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];

    const next = raw.map((item) => {
      // 已用光锁定：-1/+1 不生效，只能点卡片退回未用光
      if (item.id !== id || item.finished) return item;
      const totalQty = Math.max(1, Number(item.totalQty) || 1);
      const currentUsed = Math.max(0, Number(item.usedQty) || 0);
      const nextUsed = Math.min(totalQty, Math.max(0, currentUsed + step));
      return { ...item, usedQty: nextUsed, updatedAt: Date.now() };
    });

    wx.setStorageSync('consumables', next);
    this.loadAssets();
    const target = next.find((item) => item.id === id);
    if (target && !target.finished && Number(target.usedQty) >= Math.max(1, Number(target.totalQty) || 1)) {
      this.confirmFinished(id);
    }
  },

  onSliderChanging(e) {
    const { id } = e.currentTarget.dataset;
    const val = Number(e.detail.value) || 0;
    const target = this.data.displayAssets.find((item) => item.id === id);
    const totalQty = target ? Math.max(1, Number(target.totalQty) || 1) : 100;
    const percent = Math.min(100, Math.max(0, Math.round((val / totalQty) * 100)));
    this.setData({ draggingId: id, draggingPercent: percent });
  },

  onSliderChange(e) {
    const { id } = e.currentTarget.dataset;
    const nextUsedVal = Number(e.detail.value) || 0;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];

    const next = raw.map((item) => {
      if (item.id !== id || item.finished) return item;
      const totalQty = Math.max(1, Number(item.totalQty) || 1);
      const nextUsed = Math.min(totalQty, Math.max(0, nextUsedVal));
      return { ...item, usedQty: nextUsed, finished: nextUsed >= totalQty ? item.finished : false, updatedAt: Date.now() };
    });

    wx.setStorageSync('consumables', next);
    this.setData({ draggingId: '' }, () => {
      this.loadAssets();
      const target = next.find((item) => item.id === id);
      if (target && !target.finished && Number(target.usedQty) >= Math.max(1, Number(target.totalQty) || 1)) {
        this.confirmFinished(id);
      }
    });
  },

  onAddConsumable() {
    wx.navigateTo({ url: '/pages/add/add?type=consumable' });
  },

  onEditConsumable(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) return;
    const target = this.data.displayAssets.find((item) => item.id === id);
    if (target && target.finished) {
      this.setData({ showRestoreModal: true, finishedId: id, finishedName: target.name || '该消耗品' });
      return;
    }
    wx.navigateTo({ url: `/pages/add/add?type=consumable&id=${encodeURIComponent(id)}` });
  },

  onRestoreNo() {
    this.setData({ showRestoreModal: false });
  },

  onRestoreYes() {
    const id = this.data.finishedId;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];
    const next = raw.map((item) => {
      if (item.id !== id) return item;
      const totalQty = Math.max(1, Number(item.totalQty) || 1);
      const used99 = Math.max(0, Math.min(totalQty - 1, Math.floor(totalQty * 0.99)));
      return { ...item, usedQty: used99, finished: false, finishedAt: null, updatedAt: Date.now() };
    });
    wx.setStorageSync('consumables', next);
    this.setData({ showRestoreModal: false }, () => this.loadAssets());
  },

  onCloseConsumableModal() {
    this.setData({ showConsumableModal: false, conDragging: false });
  },

  onConFieldInput(e) {
    const { field } = e.currentTarget.dataset;
    if (!field) return;
    this.setData({ [`conForm.${field}`]: e.detail.value }, () => {
      if (field === 'totalQty') {
        const total = Math.max(1, Number(this.data.conForm.totalQty) || 1);
        const used = Math.min(total, Math.max(0, Number(this.data.conForm.usedQty) || 0));
        this.setData({
          'conForm.usedQty': String(used),
          conUsedPercent: Math.round((used / total) * 100)
        });
      }
    });
  },

  onConSliderChanging(e) {
    const val = Number(e.detail.value) || 0;
    const total = Math.max(1, Number(this.data.conForm.totalQty) || 100);
    const percent = Math.min(100, Math.max(0, Math.round((val / total) * 100)));
    this.setData({
      conDragging: true,
      conDraggingPercent: percent,
      'conForm.usedQty': String(val),
      conUsedPercent: percent
    });
  },

  onConSliderChange(e) {
    const val = Number(e.detail.value) || 0;
    const total = Math.max(1, Number(this.data.conForm.totalQty) || 100);
    const used = Math.min(total, Math.max(0, val));
    this.setData({
      conDragging: false,
      'conForm.usedQty': String(used),
      conUsedPercent: Math.round((used / total) * 100)
    });
  },

  onConQuickAdjust(e) {
    const step = Number(e.currentTarget.dataset.delta) || 0;
    const total = Math.max(1, Number(this.data.conForm.totalQty) || 100);
    const current = Math.max(0, Number(this.data.conForm.usedQty) || 0);
    const nextUsed = Math.min(total, Math.max(0, current + step));
    this.setData({
      'conForm.usedQty': String(nextUsed),
      conUsedPercent: Math.round((nextUsed / total) * 100)
    });
  },

  onConSelectIcon(e) {
    const { icon } = e.currentTarget.dataset;
    this.setData({ 'conForm.icon': icon });
  },

  onConDateChange(e) {
    this.setData({ 'conForm.purchaseDate': e.detail.value });
  },

  onSaveConsumable() {
    const { isEditConsumable, editConsumableId, conForm, today } = this.data;
    const name = conForm.name.trim();
    const price = Number(conForm.price);
    const totalQty = 100;
    const usedQty = Number(conForm.usedQty || 0);

    if (!name) {
      wx.showToast({ title: '请输入消耗品名称', icon: 'none' });
      return;
    }
    if (!conForm.price || isNaN(price) || price < 0) {
      wx.showToast({ title: '请输入有效金额', icon: 'none' });
      return;
    }

    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];

    const record = {
      id: isEditConsumable ? editConsumableId : `con_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      icon: conForm.icon || '🧴',
      price: Number(price.toFixed(2)),
      totalQty,
      usedQty: Math.min(totalQty, Math.max(0, isNaN(usedQty) ? 0 : usedQty)),
      purchaseDate: conForm.purchaseDate || today,
      updatedAt: Date.now()
    };

    const next = isEditConsumable
      ? raw.map((item) => (item.id === editConsumableId ? { ...item, ...record } : item))
      : [record, ...raw];

    wx.setStorageSync('consumables', next);
    this.setData({ showConsumableModal: false }, () => this.loadAssets());
  },

  onDeleteConsumable() {
    const { editConsumableId, conForm } = this.data;
    wx.showModal({
      title: '确认删除',
      content: `确定要删除消耗品「${conForm.name}」吗？`,
      confirmColor: '#cf4a4a',
      success: (res) => {
        if (!res.confirm) return;
        const stored = wx.getStorageSync('consumables');
        const raw = Array.isArray(stored) ? stored : [];
        wx.setStorageSync(
          'consumables',
          raw.filter((item) => item.id !== editConsumableId)
        );
        this.setData({ showConsumableModal: false }, () => this.loadAssets());
      }
    });
  }
});
