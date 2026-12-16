// pages/consumable/consumable.js
const {
  CONSUMABLE_ICONS,
  formatDate,
  formatMoney,
  calculateConsumableStats
} = require('../../utils/util');

Page({
  data: {
    icons: CONSUMABLE_ICONS,
    today: '',
    list: [],
    draggingId: '',
    draggingPercent: 0,
    summary: {
      count: 0,
      totalSpent: '0.00',
      avgPercent: 0
    },
    showModal: false,
    isEdit: false,
    editId: '',
    form: {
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
    this.loadConsumables();
  },

  loadConsumables() {
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];
    const now = new Date();

    let totalSpent = 0;
    let percentSum = 0;

    const list = raw.map((item) => {
      const stats = calculateConsumableStats(item, now);
      totalSpent += Number(item.price) || 0;
      percentSum += stats.usagePercent;
      return {
        ...item,
        ...stats,
        unit: item.unit || '次'
      };
    });

    // 已用完的置底
    list.sort((a, b) => (a.finished ? 1 : 0) - (b.finished ? 1 : 0));
    const avgPercent = list.length > 0 ? Math.round(percentSum / list.length) : 0;

    this.setData({
      list,
      summary: {
        count: list.length,
        totalSpent: formatMoney(totalSpent),
        avgPercent
      }
    });
  },

  // 进度拉满时弹窗询问是否标记已用完
  confirmFinished(id) {
    const target = this.data.list.find((item) => item.id === id);
    const name = target ? target.name : '该消耗品';
    wx.showModal({
      title: '是否标记已用完？',
      content: `「${name}」的使用进度已达 100%，是否标记为已用完？`,
      confirmText: '是',
      cancelText: '否',
      success: (res) => {
        const stored = wx.getStorageSync('consumables');
        const raw = Array.isArray(stored) ? stored : [];
        let next;
        if (res.confirm) {
          // 标记已用完并置底
          const item = raw.find((i) => i.id === id);
          const rest = raw.filter((i) => i.id !== id);
          next = item
            ? [...rest, { ...item, usedQty: Math.max(1, Number(item.totalQty) || 1), finished: true, finishedAt: Date.now(), updatedAt: Date.now() }]
            : raw;
        } else {
          // 关闭弹窗，进度调回 99%
          next = raw.map((item) => {
            if (item.id !== id) return item;
            const totalQty = Math.max(1, Number(item.totalQty) || 1);
            const used99 = Math.max(0, Math.min(totalQty - 1, Math.floor(totalQty * 0.99)));
            return { ...item, usedQty: used99, finished: false, updatedAt: Date.now() };
          });
        }
        wx.setStorageSync('consumables', next);
        this.loadConsumables();
      }
    });
  },

  onQuickAdjust(e) {
    const { id, delta } = e.currentTarget.dataset;
    const step = Number(delta) || 0;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];

    const next = raw.map((item) => {
      if (item.id !== id) return item;
      const totalQty = Math.max(1, Number(item.totalQty) || 1);
      const currentUsed = Math.max(0, Number(item.usedQty) || 0);
      const nextUsed = Math.min(totalQty, Math.max(0, currentUsed + step));
      return { ...item, usedQty: nextUsed, updatedAt: Date.now() };
    });

    wx.setStorageSync('consumables', next);
    this.loadConsumables();
    const target = next.find((item) => item.id === id);
    if (target && !target.finished && Number(target.usedQty) >= Math.max(1, Number(target.totalQty) || 1)) {
      this.confirmFinished(id);
    }
  },

  onSliderChanging(e) {
    const { id } = e.currentTarget.dataset;
    const val = Number(e.detail.value) || 0;
    const target = this.data.list.find((item) => item.id === id);
    const totalQty = target ? Math.max(1, Number(target.totalQty) || 1) : 100;
    const percent = Math.min(100, Math.max(0, Math.round((val / totalQty) * 100)));
    this.setData({
      draggingId: id,
      draggingPercent: percent
    });
  },

  onSliderChange(e) {
    const { id } = e.currentTarget.dataset;
    const nextUsedVal = Number(e.detail.value) || 0;
    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];

    const next = raw.map((item) => {
      if (item.id !== id) return item;
      const totalQty = Math.max(1, Number(item.totalQty) || 1);
      const nextUsed = Math.min(totalQty, Math.max(0, nextUsedVal));
      return { ...item, usedQty: nextUsed, finished: nextUsed >= totalQty ? item.finished : false, updatedAt: Date.now() };
    });

    wx.setStorageSync('consumables', next);
    this.setData({ draggingId: '' }, () => {
      this.loadConsumables();
      const target = next.find((item) => item.id === id);
      if (target && !target.finished && Number(target.usedQty) >= Math.max(1, Number(target.totalQty) || 1)) {
        this.confirmFinished(id);
      }
    });
  },

  onOpenAdd() {
    const today = this.data.today || formatDate(new Date());
    this.setData({
      showModal: true,
      isEdit: false,
      editId: '',
      form: {
        name: '',
        icon: '🧴',
        price: '',
        totalQty: '100',
        usedQty: '0',
        unit: '次',
        purchaseDate: today
      }
    });
  },

  onOpenEdit(e) {
    const { id } = e.currentTarget.dataset;
    const target = this.data.list.find((item) => item.id === id);
    if (!target) return;
    this.setData({
      showModal: true,
      isEdit: true,
      editId: target.id,
      form: {
        name: target.name || '',
        icon: target.icon || '🧴',
        price: String(target.price ?? ''),
        totalQty: String(target.totalQty ?? '100'),
        usedQty: String(target.usedQty ?? '0'),
        unit: target.unit || '次',
        purchaseDate: target.purchaseDate || this.data.today
      }
    });
  },

  onCloseModal() {
    this.setData({ showModal: false });
  },

  onStopPropagation() {},

  onFieldInput(e) {
    const { field } = e.currentTarget.dataset;
    if (!field) return;
    this.setData({ [`form.${field}`]: e.detail.value });
  },

  onSelectIcon(e) {
    const { icon } = e.currentTarget.dataset;
    this.setData({ 'form.icon': icon });
  },

  onDateChange(e) {
    this.setData({ 'form.purchaseDate': e.detail.value });
  },

  onSave() {
    const { isEdit, editId, form, today } = this.data;
    const name = form.name.trim();
    const price = Number(form.price);
    const totalQty = Number(form.totalQty);
    const usedQty = Number(form.usedQty || 0);

    if (!name) {
      wx.showToast({ title: '请输入消耗品名称', icon: 'none' });
      return;
    }
    if (!form.price || isNaN(price) || price < 0) {
      wx.showToast({ title: '请输入有效金额', icon: 'none' });
      return;
    }
    if (!totalQty || isNaN(totalQty) || totalQty <= 0) {
      wx.showToast({ title: '总量须大于 0', icon: 'none' });
      return;
    }

    const stored = wx.getStorageSync('consumables');
    const raw = Array.isArray(stored) ? stored : [];

    const record = {
      id: isEdit ? editId : `con_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      icon: form.icon || '🧴',
      price: Number(price.toFixed(2)),
      totalQty,
      usedQty: Math.min(totalQty, Math.max(0, isNaN(usedQty) ? 0 : usedQty)),
      unit: form.unit.trim() || '次',
      purchaseDate: form.purchaseDate || today,
      updatedAt: Date.now()
    };

    const next = isEdit
      ? raw.map((item) => (item.id === editId ? { ...item, ...record } : item))
      : [record, ...raw];

    wx.setStorageSync('consumables', next);
    this.setData({ showModal: false }, () => this.loadConsumables());
  },

  onDelete() {
    const { editId, form } = this.data;
    wx.showModal({
      title: '确认删除',
      content: `确定要删除消耗品「${form.name}」吗？`,
      confirmColor: '#cf4a4a',
      success: (res) => {
        if (!res.confirm) return;
        const stored = wx.getStorageSync('consumables');
        const raw = Array.isArray(stored) ? stored : [];
        wx.setStorageSync(
          'consumables',
          raw.filter((item) => item.id !== editId)
        );
        this.setData({ showModal: false }, () => this.loadConsumables());
      }
    });
  }
});
