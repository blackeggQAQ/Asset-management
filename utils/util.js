// utils/util.js

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const CATEGORIES = [
  { id: 'digital', name: '数码电子', icon: '💻', color: '#1677ff' },
  { id: 'appliance', name: '家用电器', icon: '🏠', color: '#52c41a' },
  { id: 'vehicle', name: '交通出行', icon: '🚗', color: '#fa8c16' },
  { id: 'life', name: '生活好物', icon: '🛋️', color: '#722ed1' },
  { id: 'sport', name: '运动户外', icon: '🚴', color: '#13c2c2' },
  { id: 'other', name: '其他资产', icon: '📦', color: '#8c8c8c' }
];

const DEFAULT_ICONS = [
  '💻', '📱', '⌚', '🎧', '📷', '🎮',
  '🖥️', '🚗', '🚲', '🏠', '🛋️', '🎒',
  '👟', '🎸', '☕', '📦'
];

const INCOME_TYPES = [
  { id: 'rent', name: '出租收益' },
  { id: 'cashback', name: '返现补贴' },
  { id: 'resale', name: '二手回血' },
  { id: 'dividend', name: '分红利息' },
  { id: 'other', name: '其他收益' }
];

const CONSUMABLE_ICONS = ['🧴', '🧻', '🧼', '🪥', '☕', '🍵', '💊', '🔋'];

/**
 * 将 Date 对象格式化为 YYYY-MM-DD
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 将 YYYY-MM-DD 字符串安全解析为本地零点 Date 对象（避免时区偏差）
 * @param {string} dateStr
 * @returns {Date|null}
 */
function parseLocalDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}

/**
 * 资产/消耗品的终止日期（已卖出/已退役/已用光那天），没有则 null
 * soldAt/retiredAt 为 YYYY-MM-DD，finishedAt 为时间戳
 */
function endDateOf(item = {}) {
  const raw = item.isSold ? item.soldAt : item.isRetired ? item.retiredAt : item.finished ? item.finishedAt : null;
  if (!raw) return null;
  if (typeof raw === 'number') {
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return parseLocalDate(raw);
}

/**
 * 格式化金额为保留两位小数的字符串
 * @param {number} amount
 * @returns {string}
 */
function formatMoney(amount) {
  const num = Number(amount);
  if (isNaN(num)) return '0.00';
  return num.toFixed(2);
}

/**
 * 计算单个资产的使用天数、净花费与日均花费（含可合并的附加资产）
 * 规则：购买当天计为第 1 天（daysUsed = diffDays + 1），避免除零
 * 合并总价 = 主资产购买金额 + 附加资产金额之和
 * 净花费 = 合并总价 - 资产收益
 * @param {Object} asset - 资产对象 { price, income, purchaseDate, attachments }
 * @param {Date} [referenceDate] - 参考日期（默认为今天）
 * @returns {Object}
 */
function calculateAssetStats(asset, referenceDate = new Date()) {
  const basePrice = Math.max(0, Number(asset.price) || 0);
  const refDay = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  // 附加资产/收益按各自日期生效：参考日之前还没发生的，不计入（趋势图历史点同理）；无日期的旧数据照常计
  const effectiveBy = (dateStr) => {
    const d = parseLocalDate(dateStr);
    return !d || d.getTime() <= refDay.getTime();
  };
  const attachments = Array.isArray(asset.attachments) ? asset.attachments : [];
  const attachmentsTotal = attachments.reduce(
    (sum, item) =>
      item.includeInTotal === false || !effectiveBy(item.purchaseDate)
        ? sum
        : sum + Math.max(0, Number(item.price) || 0),
    0
  );
  const endDate = endDateOf(asset);
  const soldEffective = asset.isSold && (!endDate || refDay.getTime() >= endDate.getTime());
  const soldAmount = soldEffective ? Math.max(0, Number(asset.soldAmount) || 0) : 0;
  // 卖出价高于购入价（含附加）时总花费只当 0，不出现负值
  const totalPrice = Math.max(0, basePrice + attachmentsTotal - soldAmount);
  const incomes = Array.isArray(asset.incomes) ? asset.incomes : null;
  const income = incomes
    ? incomes.reduce(
        (sum, item) => (effectiveBy(item.date) ? sum + Math.max(0, Number(item.amount) || 0) : sum),
        0
      )
    : Math.max(0, Number(asset.income) || 0);
  const netCost = Math.max(0, totalPrice - income);
  const purchase = parseLocalDate(asset.purchaseDate);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (!purchase) {
    return {
      daysUsed: 1,
      basePrice,
      attachmentsTotal,
      attachmentsCount: attachments.length,
      totalPrice,
      netCost,
      netCostText: formatMoney(netCost),
      incomeText: formatMoney(income),
      dailyCost: netCost > 0 ? netCost : 0,
      dailyCostText: formatMoney(netCost > 0 ? netCost : 0),
      priceText: formatMoney(Math.max(0, totalPrice)),
      purchasePriceText: formatMoney(basePrice + attachmentsTotal),
      soldAmountText: formatMoney(soldAmount),
      isFuture: false
    };
  }

  // 已卖出/已退役后天数冻结在终止日，日均不再继续下降
  const effectiveToday = endDate && endDate.getTime() < today.getTime() && endDate.getTime() >= purchase.getTime() ? endDate : today;
  const diffDays = Math.floor((effectiveToday.getTime() - purchase.getTime()) / MS_PER_DAY);
  const isFuture = Math.floor((today.getTime() - purchase.getTime()) / MS_PER_DAY) < 0;
  const daysUsed = isFuture ? 1 : diffDays + 1;
  const dailyCost = netCost > 0 ? netCost / daysUsed : 0;

  return {
    daysUsed,
    basePrice,
    attachmentsTotal,
    attachmentsCount: attachments.length,
    totalPrice,
    netCost,
    netCostText: formatMoney(netCost),
    incomeText: formatMoney(income),
    dailyCost,
    dailyCostText: formatMoney(dailyCost),
    priceText: formatMoney(Math.max(0, totalPrice)),
    purchasePriceText: formatMoney(basePrice + attachmentsTotal),
    soldAmountText: formatMoney(soldAmount),
    isFuture
  };
}

/**
 * 规范化资产开关默认值（兼容旧数据）
 * @param {Object} asset
 * @returns {Object}
 */
function normalizeAssetFlags(asset = {}) {
  return {
    includeInTotal: asset.includeInTotal !== false,
    includeInDaily: asset.includeInDaily !== false,
    isRetired: Boolean(asset.isRetired),
    isSold: Boolean(asset.isSold)
  };
}

/**
 * 计算指定天数范围内的资产总额与日均资产趋势序列（含固定资产与消耗品）
 * @param {Array} assets - 固定资产列表
 * @param {Array} consumables - 消耗品列表
 * @param {number|string} range - 7 | 30 | 90 | 'all'
 * @param {Date} [referenceDate] - 参考日期（默认为今天）
 * @returns {Array<{date: string, label: string, totalAmount: number, dailyCost: number}>}
 */
function calculateTrendSeries(assets = [], consumables = [], range = 30, referenceDate = new Date()) {
  const assetList = Array.isArray(assets) ? assets : [];
  const conList = Array.isArray(consumables) ? consumables : [];
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  let totalDays = Number(range) || 30;
  if (range === 'all') {
    let earliest = today.getTime();
    [...assetList, ...conList].forEach((item) => {
      const d = parseLocalDate(item.purchaseDate);
      if (d && d.getTime() < earliest) {
        earliest = d.getTime();
      }
    });
    const diff = Math.floor((today.getTime() - earliest) / MS_PER_DAY) + 1;
    totalDays = Math.max(7, diff);
  }

  const calcAtDate = (d) => {
    let totalAmount = 0;
    let dailyCost = 0;

    assetList.forEach((item) => {
      const purchase = parseLocalDate(item.purchaseDate);
      if (!purchase || purchase.getTime() > d.getTime()) return;
      const flags = normalizeAssetFlags(item);
      const stats = calculateAssetStats(item, d);
      if (flags.includeInTotal) totalAmount += Math.max(0, stats.totalPrice || 0);
      // 卖出后总花费为 0 的资产 dailyCost 已为 0；卖出之前仍按正常资产计日均
      if (flags.includeInDaily) dailyCost += Math.max(0, stats.dailyCost || 0);
    });

    conList.forEach((item) => {
      const purchase = parseLocalDate(item.purchaseDate);
      if (!purchase || purchase.getTime() > d.getTime()) return;
      const price = Math.max(0, Number(item.price) || 0);
      const stats = calculateConsumableStats(item, d);
      totalAmount += price;
      dailyCost += stats.dailyCost || 0;
    });

    return { totalAmount, dailyCost };
  };

  // 控制采样点数在 30 个以内，保证小屏渲染清晰
  const maxPoints = 30;
  const step = totalDays > maxPoints ? Math.ceil(totalDays / maxPoints) : 1;
  const points = [];

  for (let offset = totalDays - 1; offset >= 0; offset -= step) {
    const d = new Date(today.getTime() - offset * MS_PER_DAY);
    const dateStr = formatDate(d);
    const { totalAmount, dailyCost } = calcAtDate(d);

    points.push({
      date: dateStr,
      label: dateStr.slice(5),
      totalAmount: Number(totalAmount.toFixed(2)),
      dailyCost: Number(dailyCost.toFixed(2))
    });
  }

  // 确保最后一个点一定是今天
  const todayStr = formatDate(today);
  if (points.length === 0 || points[points.length - 1].date !== todayStr) {
    const { totalAmount, dailyCost } = calcAtDate(today);
    points.push({
      date: todayStr,
      label: todayStr.slice(5),
      totalAmount: Number(totalAmount.toFixed(2)),
      dailyCost: Number(dailyCost.toFixed(2))
    });
  }

  return points;
}

/**
 * 计算消耗品用量统计
 * @param {Object} item - { price, totalQty, usedQty, purchaseDate }
 * @param {Date} [referenceDate]
 * @returns {Object}
 */
function calculateConsumableStats(item, referenceDate = new Date()) {
  const price = Math.max(0, Number(item.price) || 0);
  const totalQty = Math.max(1, Number(item.totalQty) || 1);
  const usedQty = Math.min(totalQty, Math.max(0, Number(item.usedQty) || 0));
  const remainingQty = Math.max(0, totalQty - usedQty);
  const usagePercent = Math.min(100, Math.round((usedQty / totalQty) * 100));
  const unitCost = price / totalQty;

  const purchase = parseLocalDate(item.purchaseDate);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const endDate = endDateOf(item);
  const effectiveToday = endDate && purchase && endDate.getTime() < today.getTime() && endDate.getTime() >= purchase.getTime() ? endDate : today;
  const diffDays = purchase ? Math.floor((effectiveToday.getTime() - purchase.getTime()) / MS_PER_DAY) : 0;
  const daysUsed = diffDays < 0 ? 1 : diffDays + 1;
  const dailyUsage = usedQty / daysUsed;
  const estDaysLeft = dailyUsage > 0 ? Math.ceil(remainingQty / dailyUsage) : null;
  const usedAmount = price * (usedQty / totalQty);
  const dailyCost = usedAmount / daysUsed;

  return {
    totalQty,
    usedQty,
    remainingQty,
    usagePercent,
    unitCostText: formatMoney(unitCost),
    priceText: formatMoney(price),
    usedAmount,
    dailyCost,
    dailyCostText: formatMoney(dailyCost),
    daysUsed,
    dailyUsageText: dailyUsage.toFixed(1),
    estDaysLeft
  };
}

/**
 * 根据分类 ID 获取分类元数据
 * @param {string} categoryId
 * @returns {Object}
 */
function getCategoryInfo(categoryId) {
  return CATEGORIES.find((c) => c.id === categoryId) || CATEGORIES[CATEGORIES.length - 1];
}

module.exports = {
  CATEGORIES,
  DEFAULT_ICONS,
  INCOME_TYPES,
  CONSUMABLE_ICONS,
  formatDate,
  parseLocalDate,
  formatMoney,
  calculateAssetStats,
  normalizeAssetFlags,
  calculateTrendSeries,
  calculateConsumableStats,
  endDateOf,
  getCategoryInfo
};
