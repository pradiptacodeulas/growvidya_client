import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';

const centerTextPlugin = {
  id: 'studentCenterText',
  afterDraw(chart) {
    const cfg = chart.options?.plugins?.studentCenterText;
    if (!cfg || !cfg.text) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const centerX = (chartArea.left + chartArea.right) / 2;
    const centerY = (chartArea.top + chartArea.bottom) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cfg.color || '#212529';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(cfg.text), centerX, cfg.subtext ? centerY - 8 : centerY);
    if (cfg.subtext) {
      ctx.fillStyle = cfg.subtextColor || '#495057';
      ctx.font = '600 12.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(String(cfg.subtext), centerX, centerY + 12);
    }
    ctx.restore();
  },
};

const StudentChartCanvas = ({
  type = 'doughnut',
  data,
  options,
  height = 170,
  ariaLabel = 'Student summary chart',
}) => {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    chartRef.current = new Chart(canvas, {
      type,
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...options,
      },
      plugins: [centerTextPlugin],
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, data, options]);

  return (
    <div style={{ position: 'relative', height, width: '100%' }}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
    </div>
  );
};

export default StudentChartCanvas;
