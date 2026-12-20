import type { LineSeriesOption } from "echarts/charts";
import type {
  GridComponentOption,
  TooltipComponentOption,
} from "echarts/components";
import type { ComposeOption, ECharts } from "echarts/core";
import { useEffect, useRef, useState } from "react";
import styles from "./echart.module.css";

type Option = ComposeOption<
  LineSeriesOption | GridComponentOption | TooltipComponentOption
>;

export interface EChartPoint {
  /** Epoch milliseconds. */
  readonly time: number;
  readonly value: number;
  /** Shown under the value in the tooltip, such as a sample size. */
  readonly detail?: string;
}

export interface EChartSeries {
  readonly name: string;
  readonly points: ReadonlyArray<EChartPoint>;
}

export interface EChartProps {
  /** The Chart's accessible name. */
  readonly label: string;
  readonly series: ReadonlyArray<EChartSeries>;
  readonly yAxis: { readonly unit: string };
}

/** A design token's colour, resolved for the current colour scheme. */
const tokenColor = (element: HTMLElement, token: string): string => {
  const probe = document.createElement("span");
  probe.style.color = `var(${token})`;
  element.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
};

const chartOption = (
  element: HTMLElement,
  { series, yAxis }: EChartProps,
): Option => {
  const text = tokenColor(element, "--color-text-muted");
  const border = tokenColor(element, "--color-border");
  const accent = tokenColor(element, "--color-accent");
  return {
    animation: false,
    textStyle: { fontFamily: getComputedStyle(element).fontFamily },
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      trigger: "item",
      formatter: (params) => {
        const point = Array.isArray(params) ? undefined : params.data;
        if (!isPoint(point)) return "";
        const value = `${Math.round(point.value[1])} ${yAxis.unit}`;
        return point.detail === undefined
          ? value
          : `${value}<br>${point.detail}`;
      },
    },
    xAxis: {
      type: "time",
      axisLabel: { color: text },
      axisLine: { lineStyle: { color: border } },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: text, formatter: `{value} ${yAxis.unit}` },
      splitLine: { lineStyle: { color: border } },
    },
    series: series.map(({ name, points }) => ({
      type: "line",
      name,
      color: accent,
      showSymbol: true,
      data: points.map((point) => ({
        value: [point.time, point.value],
        detail: point.detail,
      })),
    })),
  };
};

interface DrawnPoint {
  readonly value: readonly [number, number];
  readonly detail?: string | undefined;
}

const isPoint = (data: unknown): data is DrawnPoint =>
  typeof data === "object" && data !== null && "value" in data;

/**
 * A time series drawn with ECharts on canvas, themed from the design tokens
 * and redrawn when its box resizes. It draws in the browser only; the server
 * renders its empty box at its final size.
 */
export function EChart(props: EChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [chart, setChart] = useState<ECharts>();
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    let created: ECharts | undefined;
    const observer = new ResizeObserver(() => created?.resize());
    let unmounted = false;
    void import("./init-chart.ts").then(({ initChart }) => {
      if (unmounted) return;
      created = initChart(element);
      created.on("finished", () => setDrawn(true));
      observer.observe(element);
      setChart(created);
    });
    return () => {
      unmounted = true;
      observer.disconnect();
      created?.dispose();
    };
  }, []);

  useEffect(() => {
    const element = ref.current;
    if (chart !== undefined && element !== null) {
      chart.setOption(chartOption(element, props), { notMerge: true });
    }
  }, [chart, props]);

  return (
    <div
      ref={ref}
      className={styles.chart}
      role="img"
      aria-label={props.label}
      data-drawn={drawn ? "" : undefined}
    />
  );
}
