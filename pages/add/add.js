// pages/add/add.js
const {
  CATEGORIES,
  DEFAULT_ICONS,
  INCOME_TYPES,
  CONSUMABLE_ICONS,
  calculateConsumableStats,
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
    pageType: 'asset',
    isEdit: false,
    editId: '',
    consumableIcons: CONSUMABLE_ICONS,
    today: '',
    categories: CATEGORIES,
    defaultIcons: DEFAULT_ICONS,
    incomeTypes: INCOME_TYPES,
    showCategoryModal: false,
    showIncomeModal: false,
    showAttachmentModal: false,
    showCropModal: false,
    cropSrc: '',
    cropImgW: 0,
    cropImgH: 0,
    cropTransform: '',
    cropSnap: false,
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
      isSold: false,
      totalQty: '100',
      usedQty: '0',
      usedPercent: 0,
    conDragging: false,
      unit: '次',
      finished: false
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
    const pageType = options && options.type === 'consumable' ? 'consumable' : 'asset';

    if (pageType === 'consumable') {
      wx.setNavigationBarTitle({ title: isEdit ? '编辑消耗品' : '添加消耗品' });
      if (isEdit) {
        const stored = wx.getStorageSync('consumables');
        const list = Array.isArray(stored) ? stored : [];
        const target = list.find((item) => item.id === options.id);
        if (target) {
          this.setData({
            pageType,
            isEdit: true,
            editId: target.id,
            today,
            form: {
              ...this.data.form,
              name: target.name || '',
              iconType: target.iconType || 'emoji',
              icon: target.icon || '🧴',
              price: String(target.price ?? ''),
              purchaseDate: target.purchaseDate || today,
              totalQty: String(target.totalQty ?? '100'),
              usedQty: String(target.usedQty ?? '0'),
              usedPercent: Math.round(Math.min(100, Math.max(0, (Number(target.usedQty) || 0) / Math.max(1, Number(target.totalQty) || 1) * 100))),
              unit: target.unit || '次',
              finished: Boolean(target.finished)
            }
          }, () => this.updatePreview());
          return;
        }
      }
      this.setData({
        pageType,
        today,
        'form.icon': '🧴',
        'form.purchaseDate': today
      }, () => this.updatePreview());
      return;
    }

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
              ...flags,
              soldAmount: target.soldAmount != null ? String(target.soldAmount) : '',
              soldAt: target.soldAt || '',
              retiredAt: target.retiredAt || ''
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
    if (this.data.pageType === 'consumable') {
      const f = this.data.form;
      const stats = calculateConsumableStats({
        price: Number(f.price) || 0,
        totalQty: Number(f.totalQty) || 1,
        usedQty: Number(f.usedQty) || 0,
        purchaseDate: f.purchaseDate
      });
      this.setData({
        preview: {
          daysUsed: stats.daysUsed,
          dailyCostText: stats.dailyCostText,
          usagePercent: stats.usagePercent,
          remainingQty: stats.remainingQty
        }
      });
      return;
    }
    const { price, incomes, purchaseDate, attachments } = this.data.form;
    const stats = calculateAssetStats({
      price: Number(price) || 0,
      isSold: this.data.form.isSold,
      soldAmount: Number(this.data.form.soldAmount) || 0,
      soldAt: this.data.form.soldAt || '',
      isRetired: this.data.form.isRetired,
      retiredAt: this.data.form.retiredAt || '',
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

  onConFieldInput(e) {
    const { field } = e.currentTarget.dataset;
    if (!field) return;
    let value = e.detail.value;
    if (field === 'totalQty' || field === 'usedQty') value = sanitizeDecimalInput(value);
    this.setData({ [`form.${field}`]: value }, () => this.updatePreview());
  },

  onConSliderChanging(e) {
    const val = Math.min(100, Math.max(0, Number(e.detail.value) || 0));
    this.setData({ conDragging: true, 'form.usedPercent': val });
  },

  onConSliderChange(e) {
    const val = Math.min(100, Math.max(0, Number(e.detail.value) || 0));
    this.setData({ conDragging: false, 'form.usedPercent': val, 'form.totalQty': '100', 'form.usedQty': String(val), 'form.unit': '%' }, () => this.updatePreview());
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
        this.openCropModal(tempFilePath);
      }
    });
  },

  // 自制裁剪弹窗：正方形裁剪框居中，自定义触摸拖动/双指缩放
  // 不用 movable-view：其 scale 以中心为原点、x/y 为未缩放坐标，
  // 与 clamp 回写 setData 冲突，放大后拖动会卡住/跳变。
  // 这里用 transform: translate+scale（原点左上角），状态全在 this._crop。
  openCropModal(src) {
    wx.getImageInfo({
      src,
      success: (info) => {
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const rpx = win.windowWidth / 750;
        const stageW = win.windowWidth;
        const stageH = 640 * rpx;
        const box = 480 * rpx;
        const ratio = Math.max(box / info.width, box / info.height);
        const dispW = info.width * ratio;
        const dispH = info.height * ratio;
        this._crop = {
          src, naturalW: info.width, naturalH: info.height,
          stageW, stageH, box, dispW, dispH,
          tx: (stageW - dispW) / 2,
          ty: (stageH - dispH) / 2,
          scale: 1, touches: null
        };
        this.setData({
          showCropModal: true, cropSrc: src,
          cropImgW: dispW, cropImgH: dispH, cropSnap: false,
          cropTransform: this.cropTransformStr()
        }, () => {
          // 记录舞台在屏幕中的位置，供双指缩放锚点换算
          wx.createSelectorQuery().select('.crop-stage').boundingClientRect((rect) => {
            if (rect && this._crop) this._crop.stageTop = rect.top;
          }).exec();
        });
      },
      fail: () => wx.showToast({ title: '图片读取失败', icon: 'none' })
    });
  },

  cropTransformStr() {
    const c = this._crop;
    return `translate(${c.tx}px, ${c.ty}px) scale(${c.scale})`;
  },

  applyCrop(snap) {
    this.setData({ cropSnap: !!snap, cropTransform: this.cropTransformStr() });
  },

  // 边界：图片边缘不能越过裁剪框边缘；图片小于框时居中
  clampCropPos() {
    const c = this._crop;
    const rw = c.dispW * c.scale, rh = c.dispH * c.scale;
    const boxLeft = (c.stageW - c.box) / 2;
    const boxTop = (c.stageH - c.box) / 2;
    const minTx = Math.min(boxLeft, boxLeft + c.box - rw);
    const maxTx = Math.max(boxLeft, boxLeft + c.box - rw);
    const minTy = Math.min(boxTop, boxTop + c.box - rh);
    const maxTy = Math.max(boxTop, boxTop + c.box - rh);
    c.tx = Math.min(maxTx, Math.max(minTx, c.tx));
    c.ty = Math.min(maxTy, Math.max(minTy, c.ty));
  },

  onCropTouchStart(e) {
    const c = this._crop;
    if (!c) return;
    const ts = e.touches;
    c.touches = {
      list: ts.map(t => ({ x: t.clientX, y: t.clientY })),
      tx: c.tx, ty: c.ty, scale: c.scale,
      dist: ts.length === 2 ? Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY) : 0,
      cx: ts.length === 2 ? (ts[0].clientX + ts[1].clientX) / 2 : ts[0].clientX,
      cy: ts.length === 2 ? (ts[0].clientY + ts[1].clientY) / 2 : ts[0].clientY
    };
  },

  onCropTouchMove(e) {
    const c = this._crop;
    if (!c || !c.touches) return;
    const ts = e.touches, start = c.touches;
    if (ts.length === 1 && start.list.length === 1) {
      c.tx = start.tx + (ts[0].clientX - start.list[0].clientX);
      c.ty = start.ty + (ts[0].clientY - start.list[0].clientY);
    } else if (ts.length === 2) {
      if (start.list.length !== 2) { this.onCropTouchStart(e); return; }
      const dist = Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
      const cx = (ts[0].clientX + ts[1].clientX) / 2;
      const cy = (ts[0].clientY + ts[1].clientY) / 2;
      const newScale = Math.min(4, Math.max(0.5, start.scale * dist / start.dist));
      // 以双指中心为锚点缩放：中心下的图片点保持不动
      const stageTop = c.stageTop || 0;
      const ax = start.cx, ay = start.cy - stageTop;
      const ratio = newScale / start.scale;
      c.tx = ax - (ax - start.tx) * ratio + (cx - start.cx);
      c.ty = ay - (ay - start.ty) * ratio + (cy - start.cy);
      c.scale = newScale;
    } else {
      this.onCropTouchStart(e);
      return;
    }
    this.clampCropPos();
    this.applyCrop(false);
  },

  onCropTouchEnd(e) {
    const c = this._crop;
    if (!c) return;
    if (e.touches && e.touches.length > 0) { this.onCropTouchStart(e); return; }
    c.touches = null;
    this.clampCropPos();
    this.applyCrop(false);
  },

  onCropCancel() {
    this.setData({ showCropModal: false, cropSrc: '' });
    this._crop = null;
  },

  onCropConfirm() {
    const c = this._crop;
    if (!c) return;
    const boxLeft = (c.stageW - c.box) / 2;
    const boxTop = (c.stageH - c.box) / 2;
    const renderedW = c.dispW * c.scale;
    const renderedH = c.dispH * c.scale;
    // 裁剪框在原图中的区域
    let sx = ((boxLeft - c.tx) / renderedW) * c.naturalW;
    let sy = ((boxTop - c.ty) / renderedH) * c.naturalH;
    let sSize = (c.box / renderedW) * c.naturalW;
    // 钳制到图片范围内
    sSize = Math.min(sSize, c.naturalW, c.naturalH);
    sx = Math.min(Math.max(0, sx), c.naturalW - sSize);
    sy = Math.min(Math.max(0, sy), c.naturalH - sSize);

    const query = wx.createSelectorQuery();
    query.select('#cropCanvas').fields({ node: true, size: true }).exec((res) => {
      if (!res || !res[0] || !res[0].node) return;
      const canvas = res[0].node;
      const ctx = canvas.getContext('2d');
      canvas.width = 300;
      canvas.height = 300;
      const img = canvas.createImage();
      img.onload = () => {
        ctx.clearRect(0, 0, 300, 300);
        ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, 300, 300);
        wx.canvasToTempFilePath({
          canvas,
          width: 300,
          height: 300,
          destWidth: 300,
          destHeight: 300,
          fileType: 'jpg',
          quality: 0.92,
          success: (r) => {
            const fs = wx.getFileSystemManager();
            fs.saveFile({
              tempFilePath: r.tempFilePath,
              success: (saved) => this.setData({ 'form.iconType': 'image', 'form.icon': saved.savedFilePath }),
              fail: () => this.setData({ 'form.iconType': 'image', 'form.icon': r.tempFilePath })
            });
            this.setData({ showCropModal: false, cropSrc: '' });
            this._crop = null;
          },
          fail: () => wx.showToast({ title: '裁剪失败，请重试', icon: 'none' })
        });
      };
      img.onerror = () => wx.showToast({ title: '图片加载失败', icon: 'none' });
      img.src = c.src;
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

  onSoldAmountInput(e) {
    const value = sanitizeDecimalInput(e.detail.value);
    this.setData({ 'form.soldAmount': value }, () => this.updatePreview());
  },

  onSwitchChange(e) {
    const { field } = e.currentTarget.dataset;
    if (!field) return;
    const value = Boolean(e.detail.value);
    const patch = { [`form.${field}`]: value };
    // 已卖出与已退役互斥，避免两个印章/状态同时存在
    if (value && field === 'isSold') patch['form.isRetired'] = false;
    if (value && field === 'isRetired') patch['form.isSold'] = false;
    this.setData(patch, () => this.updatePreview());
  },

  onSave() {
    if (this.data.pageType === 'consumable') {
      this.onSaveConsumable();
      return;
    }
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
      soldAmount: form.isSold ? Number((Number(form.soldAmount) || 0).toFixed(2)) : 0,
      soldAt: form.isSold ? (form.soldAt || formatDate(new Date())) : '',
      retiredAt: form.isRetired ? (form.retiredAt || formatDate(new Date())) : '',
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

  onSaveConsumable() {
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
    if (!form.purchaseDate) {
      wx.showToast({ title: '请选择购买日期', icon: 'none' });
      return;
    }
    const stored = wx.getStorageSync('consumables');
    const list = Array.isArray(stored) ? stored : [];
    const clampedUsed = Math.min(totalQty, Math.max(0, isNaN(usedQty) ? 0 : usedQty));
    const record = {
      id: isEdit ? editId : `con_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      icon: form.icon || '🧴',
      iconType: form.iconType || 'emoji',
      price: Number(price.toFixed(2)),
      totalQty,
      usedQty: clampedUsed,
      unit: (form.unit || '').trim() || '次',
      purchaseDate: form.purchaseDate || today,
      // 进度拉回不满时取消已用光标记；仍满则保留原标记
      finished: clampedUsed >= totalQty ? Boolean(form.finished) : false,
      updatedAt: Date.now()
    };
    const next = isEdit
      ? list.map((item) => (item.id === editId ? { ...item, ...record } : item))
      : [record, ...list];
    wx.setStorageSync('consumables', next);
    wx.showToast({ title: isEdit ? '已更新' : '已保存', icon: 'success', duration: 1200 });
    setTimeout(() => wx.navigateBack(), 400);
  },

  onDelete() {
    if (this.data.pageType === 'consumable') {
      const { editId, form } = this.data;
      wx.showModal({
        title: '确认删除',
        content: `确定要删除消耗品「${form.name}」吗？`,
        confirmColor: '#cf4a4a',
        success: (res) => {
          if (!res.confirm) return;
          const stored = wx.getStorageSync('consumables');
          const list = Array.isArray(stored) ? stored : [];
          wx.setStorageSync('consumables', list.filter((item) => item.id !== editId));
          wx.showToast({ title: '已删除', icon: 'success', duration: 1200 });
          setTimeout(() => wx.navigateBack(), 400);
        }
      });
      return;
    }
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
