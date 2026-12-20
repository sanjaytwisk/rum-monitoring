import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { init, use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

// Only the modules these Charts use, never all of ECharts (ADR 0010). EChart
// imports this file when it first draws, so no page's first load carries it.
use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

/** Starts an ECharts instance drawing into this element. */
export const initChart = (element: HTMLElement) => init(element);
