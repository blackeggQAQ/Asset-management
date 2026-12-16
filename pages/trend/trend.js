// pages/trend/trend.js
const {
  formatMoney,
  calculateTrendSeries
} = require('../../utils/util');

const RANGE_OPTIONS = [
  { key: 7, label: '近7天' },
  { key: 30, label: '近30天' },
  { key: 90, label: '近90天' },
  { key: 'all', label: '全部' }
];

Page({
  data: {
    rangeOptions: RANGE_OPTIONS,
    activeRange: 30,
    activeMetric: 'totalAmount', // 'totalAmount' | 'dailyCost'
    currentTotal: '0.00',
    currentDaily: '0.00',
    series: [],
    displayRecords: []
  },

  onShow() {
    this.refreshTrend();
  },

  onSelectRange(e) {
    const { key } = e.currentTarget.dataset;
    const activeRange = key === 'all' ? 'all' : Number(key);
    this.setData({ activeRange }, () => {
      this.refreshTrend();
    });
  },

  onSelectMetric(e) {
    const { metric } = e.currentTarget.dataset;
    if (!metric || metric === this.data.activeMetric) return;
    this.setData({ activeMetric: metric }, () => {
      this.drawChart();
    });
  },

  refreshTrend() {
    const storedAssets = wx.getStorageSync('assets');
    const assets = Array.isArray(storedAssets) ? storedAssets : [];
    const storedConsumables = wx.getStorageSync('consumables');
    const consumables = Array.isArray(storedConsumables) ? storedConsumables : [];
    const series = calculateTrendSeries(assets, consumables, this.data.activeRange, new Date());

    const latest = series.length > 0 ? series[series.length - 1] : { totalAmount: 0, dailyCost: 0 };
    const displayRecords = [...series]
      .reverse()
      .map((item) => ({
        ...item,
        totalText: formatMoney(item.totalAmount),
        dailyText: formatMoney(item.dailyCost)
      }));

    this.setData(
      {
        series,
        displayRecords,
        currentTotal: formatMoney(latest.totalAmount),
        currentDaily: formatMoney(latest.dailyCost)
      },
      () => {
        this.drawChart();
      }
    );
  },

  drawChart() {
    const { series, activeMetric } = this.data;
    if (!series || series.length === 0) return;

    const query = wx.createSelectorQuery();
    query
      .select('#trendCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const width = res[0].width;
        const height = res[0].height;
        const dpr = (wx.getWindowInfo && wx.getWindowInfo().pixelRatio) || 2;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, height);

        const padLeft = 54;
        const padRight = 18;
        const padTop = 34;
        const padBottom = 30;
        const chartW = width - padLeft - padRight;
        const chartH = height - padTop - padBottom;

        const values = series.map((item) => item[activeMetric] || 0);
        let minVal = Math.min(...values);
        let maxVal = Math.max(...values);
        if (maxVal === minVal) {
          maxVal = minVal === 0 ? 100 : minVal * 1.2;
          minVal = minVal > 0 ? minVal * 0.8 : minVal * 1.2 - 100;
        } else {
          const span = maxVal - minVal;
          minVal = minVal - span * 0.1;
          maxVal = maxVal + span * 0.1;
        }

        // 绘制水平网格线与 Y 轴刻度
        ctx.strokeStyle = '#efe7d6';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#8c7d6b';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        const gridCount = 4;
        for (let i = 0; i <= gridCount; i++) {
          const ratio = i / gridCount;
          const y = padTop + chartH * (1 - ratio);
          const val = minVal + (maxVal - minVal) * ratio;

          ctx.beginPath();
          ctx.setLineDash([4, 4]);
          ctx.moveTo(padLeft, y);
          ctx.lineTo(padLeft + chartW, y);
          ctx.stroke();
          ctx.setLineDash([]);

          const label = val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(0);
          ctx.fillText(label, padLeft - 8, y);
        }

        // 计算坐标点
        const pts = series.map((item, idx) => {
          const x =
            series.length === 1
              ? padLeft + chartW / 2
              : padLeft + (chartW * idx) / (series.length - 1);
          const norm = (item[activeMetric] - minVal) / (maxVal - minVal);
          const y = padTop + chartH * (1 - norm);
          return { x, y };
        });

        // 渐变填充区域
        const grad = ctx.createLinearGradient(0, padTop, 0, padTop + chartH);
        grad.addColorStop(0, 'rgba(198, 142, 63, 0.28)');
        grad.addColorStop(1, 'rgba(198, 142, 63, 0.02)');

        ctx.beginPath();
        ctx.moveTo(pts[0].x, padTop + chartH);
        pts.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(pts[pts.length - 1].x, padTop + chartH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // 折线
        ctx.beginPath();
        ctx.strokeStyle = '#c68e3f';
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        // 每日数据点 + 数值标记
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'center';
        // 近7天每日加点标数值；其他范围按步进展示，约每隔若干天标一个
        const step = pts.length <= 7 ? 1 : Math.ceil(pts.length / 7);
        const labelY = padTop + chartH + 8;
        const placed = []; // 已放置数值标签的包围盒，用于避让
        const overlaps = (box) =>
          placed.some(
            (b) =>
              box.left < b.right + 2 &&
              box.right > b.left - 2 &&
              box.top < b.bottom + 2 &&
              box.bottom > b.top - 2
          );
        pts.forEach((p, idx) => {
          if (idx % step !== 0 && idx !== pts.length - 1) return;
          // 倒数第二个标记与最后一个太近时跳过，避免数字重叠
          if (idx !== pts.length - 1 && pts.length - 1 - idx < step && pts[pts.length - 1].x - p.x < 52) return;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#c68e3f';
          ctx.lineWidth = 2;
          ctx.stroke();
          const v = series[idx][activeMetric] || 0;
          const text = v >= 1000 ? v.toFixed(0) : v.toFixed(2);
          const textW = ctx.measureText(text).width;
          const textH = 9;
          // 上下交错标注；点靠近底部时标在上方，避免压到 X 轴日期，
          // 点靠近顶部时标在下方，避免顶出画布
          const nearBottom = p.y > padTop + chartH - 26;
          const nearTop = p.y < padTop + 16;
          const preferAbove = nearTop ? false : nearBottom || Math.floor(idx / step) % 2 === 0;
          // 依次尝试：首选侧、另一侧，再横向微移，直到与已放标签不重叠
          let chosen = null;
          const offsets = [0, -14, 14, -28, 28];
          for (const above of [preferAbove, !preferAbove]) {
            for (const dx of offsets) {
              // 按实际文字宽度夹紧，避免首尾标签超出画布或挤向相邻标签
              const tx = Math.min(
                Math.max(p.x + dx, textW / 2 + 2),
                width - textW / 2 - 2
              );
              const ty = above ? p.y - 6 : p.y + 6;
              const box = {
                left: tx - textW / 2,
                right: tx + textW / 2,
                top: above ? ty - textH : ty,
                bottom: above ? ty : ty + textH
              };
              if (box.top < 1 || box.bottom > labelY - 2) continue;
              if (!overlaps(box)) {
                chosen = { tx, ty, above, box };
                break;
              }
            }
            if (chosen) break;
          }
          if (!chosen) {
            // 实在避不开时退回首选侧原位，保证数值始终可见
            const tx = Math.min(Math.max(p.x, textW / 2 + 2), width - textW / 2 - 2);
            const ty = preferAbove ? Math.max(textH + 1, p.y - 6) : Math.min(labelY - textH - 2, p.y + 6);
            chosen = {
              tx,
              ty,
              above: preferAbove,
              box: {
                left: tx - textW / 2,
                right: tx + textW / 2,
                top: preferAbove ? ty - textH : ty,
                bottom: preferAbove ? ty : ty + textH
              }
            };
          }
          placed.push(chosen.box);
          ctx.fillStyle = '#6e5a3e';
          ctx.textBaseline = chosen.above ? 'bottom' : 'top';
          ctx.fillText(text, chosen.tx, chosen.ty);
        });

        // X 轴首中尾日期
        ctx.fillStyle = '#8c7d6b';
        ctx.font = '10px sans-serif';
        ctx.textBaseline = 'top';

        ctx.textAlign = 'left';
        ctx.fillText(series[0].label, padLeft, labelY);

        if (series.length > 2) {
          const midIdx = Math.floor(series.length / 2);
          ctx.textAlign = 'center';
          ctx.fillText(series[midIdx].label, pts[midIdx].x, labelY);
        }

        ctx.textAlign = 'right';
        ctx.fillText(series[series.length - 1].label, padLeft + chartW, labelY);
      });
  }
});
