"use client";

// Registrazione Chart.js + wrapper a tema scuro (porting dal Journal).
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";
import { Line, Radar } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

const AXIS = "#93a6c0";
const GRID = "#1c2b42";

export function LineChart({
  labels,
  datasets,
  yMin,
  yMax,
  yStep,
  yPct,
  height = 200,
}: {
  labels: string[];
  datasets: any[];
  yMin?: number;
  yMax?: number;
  yStep?: number;
  yPct?: boolean;
  height?: number;
}) {
  return (
    <div className="chartbox" style={{ position: "relative", height, width: "100%" }}>
      <Line
        data={{ labels, datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: AXIS, font: { size: 11 } } } },
          scales: {
            x: {
              ticks: { color: AXIS, maxRotation: 60, minRotation: 0, font: { size: 9 } },
              grid: { color: GRID },
            },
            y: {
              min: yMin,
              max: yMax,
              ticks: {
                color: AXIS,
                stepSize: yStep,
                callback: yPct ? (v: any) => v + "%" : undefined,
              },
              grid: { color: GRID },
            },
          },
        }}
      />
    </div>
  );
}

export function RadarChart({
  labels,
  datasets,
  height = 280,
  rMax = 5,
}: {
  labels: string[];
  datasets: any[];
  height?: number;
  rMax?: number;
}) {
  return (
    <div className="chartbox radar" style={{ position: "relative", height, width: "100%" }}>
      <Radar
        data={{ labels, datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: AXIS } } },
          scales: {
            r: {
              min: 0,
              max: rMax,
              ticks: { display: false },
              grid: { color: "#27405f" },
              angleLines: { color: "#27405f" },
              pointLabels: { color: AXIS, font: { size: 10 } },
            },
          },
        }}
      />
    </div>
  );
}
