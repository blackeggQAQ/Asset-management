// pages/add/add.js
const {
  CATEGORIES,
  DEFAULT_ICONS,
  INCOME_TYPES,
  formatDate,
  formatMoney,
  calculateAssetStats,
  normalizeAssetFlags,
  getCategoryInfo
} = require('../../utils/util');

/**
 * 过滤并限制金额输入为最多两位小数
 * @param {string} raw
 * @returns {string}
 */
function sanitizeDecimalInput(raw) {
  let value = String(raw || '').replace(/[^\d.]/g, '');
  const parts = value.split('.');
  if (parts.length > 2) {
    value = `${parts[0]}.${parts.slice(1).join('')}`;
  }
  if (parts[1] && parts[1].length > 2) {
    value = `${parts[0]}.${parts[1].slice(0, 2)}`;
  }
  return value;
}

Page({
  data: {
    isEdit: false,
    editId: '',
    today: '',
    categories: CATEGORIES,
    defaultIcons: DEFAULT_ICONS,
    incomeTypes: INCOME_TYPES,
    showCategoryModal: false,
    showIncomeModal: false,
    showAttachmentModal: false,
    categoryInfo: getCategoryInfo('digital'),
    incomeSummaryText: '未添加',
    attachmentSummaryText: '未添加',
    form: {
      name: '',
      category: 'digital',
      iconType: 'emoji',
      icon: '💻',
      price: '',
      incomes: [],
      purchaseDate: '',
      attachments: [],
      note: '',
      includeInTotal: true,
      includeInDaily: true,
      isRetired: false,
      isSold: false
    },
    newIncome: {
      type: 'rent',
      typeName: '出租收益',
      amount: '',
      date: '',
      note: ''
    },
    newAttachment: {
      name: '',
      price: '',
      purchaseDate: '',
      includeInTotal: true
    },
    preview: {
      daysUsed: 1,
      dailyCostText: '0.00'
    }
  },

  onLoad(options) {
    const today = formatDate(new Date());
    const isEdit = Boolean(options && options.id);

    if (isEdit) {
      const assets = wx.getStorageSync('assets') || [];
      const target = assets.find((item) => item.id === options.id);
      if (target) {
        const flags = normalizeAssetFlags(target);
        const existingIncomes = Array.isArray(target.incomes)
          ? target.incomes
          : Number(target.income) > 0
            ? [{
                id: `inc_legacy_${Date.now()}`,
                type: 'other',
                typeName: '其他收益',
                amount: Number(target.income),
                date: target.purchaseDate || today,
                note: ''
              }]
            : [];
        wx.setNavigationBarTitle({ title: '编辑资产' });
        this.setData(
          {
            isEdit: true,
            editId: target.id,
            today,
            categoryInfo: getCategoryInfo(target.category || 'digital'),
            form: {
              name: target.name || '',
              category: target.category || 'digital',
              iconType: target.iconType || 'emoji',
              icon: target.icon || '💻',
              price: String(target.price ?? ''),
              incomes: existingIncomes,
              purchaseDate: target.purchaseDate || today,
              attachments: Array.isArray(target.attachments) ? target.attachments : [],
              note: target.note || '',
              ...flags
            },
            'newIncome.date': today,
            'newAttachment.purchaseDate': today
          },
          () => this.updatePreview()
        );
        return;
      }
    }

    this.setData(
      {
        today,
        'form.purchaseDate': today,
        'newIncome.date': today,
        'newAttachment.purchaseDate': today
      },
      () => this.updatePreview()
    );
  },

  updatePreview() {
    const { price, incomes, purchaseDate, attachments } = this.data.form;
    const stats = calculateAssetStats({
      price: Number(price) || 0,
      incomes,
      purchaseDate,
      attachments
    });

    const incomeSummaryText =
      incomes.length > 0
        ? `共 ${incomes.length} 笔，合计 ¥${stats.incomeText}`
        : '未添加';
    const attachmentSummaryText =
      attachments.length > 0
        ? `已合并 ${attachments.length} 项，共 ¥${formatMoney(stats.attachmentsTotal)}`
        : '未添加';

    this.setData({
      incomeSummaryText,
      attachmentSummaryText,
      preview: {
        daysUsed: stats.daysUsed,
        dailyCostText: stats.dailyCostText
      }
    });
  },

  onNameInput(e) {
    this.setData({ 'form.name': e.detail.value });
  },

  onPriceInput(e) {
    const value = sanitizeDecimalInput(e.detail.value);
    this.setData({ 'form.price': value }, () => this.updatePreview());
  },

  onIncomeInput(e) {
    const value = sanitizeDecimalInput(e.detail.value);
    this.setData({ 'form.income': value }, () => this.updatePreview());
  },

  onDateChange(e) {
    this.setData({ 'form.purchaseDate': e.detail.value }, () => this.updatePreview());
  },

  onOpenModal(e) {
    const { modal } = e.currentTarget.dataset;
    if (!modal) return;
    this.setData({ [modal]: true });
  },

  onCloseModal() {
    this.setData({
      showCategoryModal: false,
      showIncomeModal: false,
      showAttachmentModal: false
    });
  },

  onStopPropagation() {},

  onCategorySelect(e) {
    const { id } = e.currentTarget.dataset;
    this.setData({
      'form.category': id,
      categoryInfo: getCategoryInfo(id),
      showCategoryModal: false
    });
  },

  onSelectIncomeType(e) {
    const { id, name } = e.currentTarget.dataset;
    this.setData({
      'newIncome.type': id,
      'newIncome.typeName': name
    });
  },

  onIncomeAmountInput(e) {
    const value = sanitizeDecimalInput(e.detail.value);
    this.setData({ 'newIncome.amount': value });
  },

  onIncomeDateChange(e) {
    this.setData({ 'newIncome.date': e.detail.value });
  },

  onIncomeNoteInput(e) {
    this.setData({ 'newIncome.note': e.detail.value });
  },

  onAddIncomeRecord() {
    const { newIncome, form, today } = this.data;
    const amount = Number(newIncome.amount);

    if (!newIncome.amount || isNaN(amount) || amount <= 0) {
      wx.showToast({ title: '请输入有效的收益金额', icon: 'none' });
      return;
    }

    const record = {
      id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: newIncome.type,
      typeName: newIncome.typeName,
      amount: Number(amount.toFixed(2)),
      date: newIncome.date || today,
      note: newIncome.note.trim()
    };

    const nextIncomes = [...form.incomes, record];
    this.setData(
      {
        'form.incomes': nextIncomes,
        newIncome: {
          type: 'rent',
          typeName: '出租收益',
          amount: '',
          date: today,
          note: ''
        }
      },
      () => this.updatePreview()
    );
  },

  onRemoveIncomeRecord(e) {
    const { id } = e.currentTarget.dataset;
    const nextIncomes = this.data.form.incomes.filter((item) => item.id !== id);
    this.setData({ 'form.incomes': nextIncomes }, () => this.updatePreview());
  },

  onSelectDefaultIcon(e) {
    const { icon } = e.currentTarget.dataset;
    this.setData({
      'form.iconType': 'emoji',
      'form.icon': icon
    });
  },

  onUploadIcon() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempFilePath = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!tempFilePath) return;

        const fs = wx.getFileSystemManager();
        fs.saveFile({
          tempFilePath,
          success: (saved) => {
            this.setData({
              'form.iconType': 'image',
              'form.icon': saved.savedFilePath
            });
          },
          fail: () => {
            this.setData({
              'form.iconType': 'image',
              'form.icon': tempFilePath
            });
          }
        });
      }
    });
  },

  onAttachmentNameInput(e) {
    this.setData({ 'newAttachment.name': e.detail.value });
  },

  onAttachmentPriceInput(e) {
    const value = sanitizeDecimalInput(e.detail.value);
    this.setData({ 'newAttachment.price': value });
  },

  onAttachmentDateChange(e) {
    this.setData({ 'newAttachment.purchaseDate': e.detail.value });
  },

  onAttachmentSwitchChange(e) {
    this.setData({ 'newAttachment.includeInTotal': Boolean(e.detail.value) });
  },

  onAddAttachment() {
    const { newAttachment, form, today } = this.data;
    const name = newAttachment.name.trim();
    const price = Number(newAttachment.price);

    if (!name) {
      wx.showToast({ title: '请输入附加资产名称', icon: 'none' });
      return;
    }
    if (!newAttachment.price || isNaN(price) || price <= 0) {
      wx.showToast({ title: '请输入有效的附加金额', icon: 'none' });
      return;
    }

    const item = {
      id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      price: Number(price.toFixed(2)),
      purchaseDate: newAttachment.purchaseDate || today,
      includeInTotal: Boolean(newAttachment.includeInTotal)
    };

    const nextAttachments = [...form.attachments, item];
    this.setData(
      {
        'form.attachments': nextAttachments,
        newAttachment: { name: '', price: '', purchaseDate: today, includeInTotal: true }
      },
      () => this.updatePreview()
    );
  },

  onRemoveAttachment(e) {
    const { id } = e.currentTarget.dataset;
    const nextAttachments = this.data.form.attachments.filter((item) => item.id !== id);
    this.setData({ 'form.attachments': nextAttachments }, () => this.updatePreview());
  },

  onNoteInput(e) {
    this.setData({ 'form.note': e.detail.value });
  },

  onSwitchChange(e) {
    const { field } = e.currentTarget.dataset;
    if (!field) return;
    this.setData({ [`form.${field}`]: Boolean(e.detail.value) });
  },

  onSave() {
    const { isEdit, editId, form } = this.data;
    const name = form.name.trim();
    const price = Number(form.price);
    const totalIncome = form.incomes.reduce(
      (sum, item) => sum + Math.max(0, Number(item.amount) || 0),
      0
    );

    if (!name) {
      wx.showToast({ title: '请输入资产名称', icon: 'none' });
      return;
    }

    if (!form.price || isNaN(price) || price <= 0) {
      wx.showToast({ title: '请输入有效的购买金额', icon: 'none' });
      return;
    }

    if (!form.purchaseDate) {
      wx.showToast({ title: '请选择购买日期', icon: 'none' });
      return;
    }

    const stored = wx.getStorageSync('assets');
    const assets = Array.isArray(stored) ? stored : [];

    const record = {
      id: isEdit ? editId : `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      category: form.category,
      iconType: form.iconType || 'emoji',
      icon: form.icon || '💻',
      price: Number(price.toFixed(2)),
      income: Number(totalIncome.toFixed(2)),
      incomes: form.incomes,
      purchaseDate: form.purchaseDate,
      attachments: form.attachments,
      note: form.note.trim(),
      includeInTotal: Boolean(form.includeInTotal),
      includeInDaily: Boolean(form.includeInDaily),
      isRetired: Boolean(form.isRetired),
      isSold: Boolean(form.isSold),
      updatedAt: Date.now()
    };

    let nextAssets;
    if (isEdit) {
      nextAssets = assets.map((item) => (item.id === editId ? { ...item, ...record } : item));
    } else {
      record.createdAt = Date.now();
      nextAssets = [record, ...assets];
    }

    wx.setStorageSync('assets', nextAssets);
    wx.showToast({
      title: isEdit ? '已更新' : '已保存',
      icon: 'success',
      duration: 1200
    });

    setTimeout(() => {
      wx.navigateBack();
    }, 400);
  },

  onDelete() {
    const { editId, form } = this.data;
    wx.showModal({
      title: '确认删除',
      content: `确定要删除资产「${form.name}」吗？`,
      confirmColor: '#f53f3f',
      success: (res) => {
        if (!res.confirm) return;
        const stored = wx.getStorageSync('assets');
        const assets = Array.isArray(stored) ? stored : [];
        const nextAssets = assets.filter((item) => item.id !== editId);
        wx.setStorageSync('assets', nextAssets);
        wx.showToast({ title: '已删除', icon: 'success', duration: 1200 });
        setTimeout(() => {
          wx.navigateBack();
        }, 400);
      }
    });
  }
});
