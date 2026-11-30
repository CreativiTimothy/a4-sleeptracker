/*
 * Vega-Lite specs (chart descriptions) for the four Statistics charts.
 * Vega-Lite was covered in the TypeScript & Data Visualization lecture: a chart is described as
 * data + a mark (line, area, bar) + encodings that map data fields to x, y, and color.
 */
import { VisualizationSpec } from 'vega-embed';
import { DayPoint } from '../utils/stats-utils';

/** Colors read from the current theme so the charts match light/dark mode and the accent color. */
export interface ChartTheme {
  primary: string;
  text: string;
  grid: string;
}

const HEIGHT = 200;

/** Settings shared by every chart. */
function base(theme: ChartTheme) {
  return {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    width: 'container' as const,
    height: HEIGHT,
    autosize: { type: 'fit' as const, contains: 'padding' as const },
    background: 'transparent',
    config: {
      font: '-apple-system, "Roboto", "Segoe UI", sans-serif',
      view: { stroke: null },
      axis: {
        labelColor: theme.text, titleColor: theme.text, gridColor: theme.grid, domainColor: theme.grid,
        tickColor: theme.grid, labelFontSize: 12, titleFontSize: 12, titleFontWeight: 600,
      },
    },
  };
}

/** x-axis: the day of the week, in order. The domain lists all 7 days, even days with nothing logged. */
function xEncoding(points: DayPoint[]) {
  return {
    field: 'label', type: 'ordinal' as const, title: null,
    scale: { domain: points.map((p) => p.label) },
    sort: null, axis: { labelAngle: 0 },
  };
}

/** 1. Sleep duration: filled line (area) chart, y-axis from 0, gridlines every half hour. */
export function durationSpec(points: DayPoint[], theme: ChartTheme): VisualizationSpec {
  const values = points.filter((p) => p.hoursRounded !== null);
  const top = Math.max(8, Math.ceil(Math.max(0, ...values.map((p) => p.hoursRounded!))) + 1);
  const halfSteps = Array.from({ length: top * 2 + 1 }, (_, i) => i / 2);
  return {
    ...base(theme),
    data: { values },
    mark: {
      type: 'area', color: theme.primary, opacity: 0.25, interpolate: 'monotone',
      line: { color: theme.primary, strokeWidth: 2.5 },
      point: { color: theme.primary, filled: true, size: 60 },
    },
    encoding: {
      x: xEncoding(points),
      y: {
        field: 'hoursRounded', type: 'quantitative', title: 'Hours slept',
        scale: { domain: [0, top] },
        // A grid line every 0.5 hours, but only whole hours get a label.
        axis: { values: halfSteps, labelExpr: 'datum.value % 1 == 0 ? format(datum.value, "d") : ""' },
      },
      tooltip: [
        { field: 'date', title: 'Day' },
        { field: 'hours', title: 'Hours', format: '.1f' },
      ],
    },
  } as VisualizationSpec;
}

/** Vega expression that turns "hours after noon" into a clock label (10 -> "10 PM", 13 -> "1 AM"). */
const HOUR = '((floor(datum.value) + 12) % 24)';
const CLOCK_LABEL = `${HOUR} == 0 ? "12 AM" : ${HOUR} < 12 ? ${HOUR} + " AM" : ${HOUR} == 12 ? "12 PM" : (${HOUR} - 12) + " PM"`;

/**
 * 2. Bedtime to wake time: floating bars. Each bar starts at bedtime (near the top) and fills
 * down to the wake-up time. The y-axis runs from the earliest bedtime to the latest wake time.
 */
export function bedWakeSpec(points: DayPoint[], theme: ChartTheme): VisualizationSpec {
  const values = points.filter((p) => p.bed !== null && p.wake !== null).map((p) => ({
    ...p,
    bedText: clockLabel(p.bed!),
    wakeText: clockLabel(p.wake!),
  }));
  const min = Math.floor(Math.min(...values.map((p) => p.bed!)));
  const max = Math.ceil(Math.max(...values.map((p) => p.wake!)));
  const step = max - min > 9 ? 2 : 1; // fewer labels when the range is long
  const ticks = [];
  for (let h = min; h <= max; h += step) {
    ticks.push(h);
  }
  return {
    ...base(theme),
    data: { values },
    mark: { type: 'bar', color: theme.primary, cornerRadius: 6, width: { band: 0.55 } },
    encoding: {
      x: xEncoding(points),
      y: {
        field: 'bed', type: 'quantitative', title: 'Bedtime → wake time',
        scale: { domain: [min, max], reverse: true }, // reverse: earlier times at the top
        axis: { values: ticks, labelExpr: CLOCK_LABEL },
      },
      y2: { field: 'wake' },
      tooltip: [
        { field: 'date', title: 'Day' },
        { field: 'bedText', title: 'Went to bed' },
        { field: 'wakeText', title: 'Woke up' },
      ],
    },
  } as VisualizationSpec;
}

/** 3. Sleepiness: daily average line chart, 1 (wide awake) at the top so "up" always means better. */
export function sleepinessSpec(points: DayPoint[], theme: ChartTheme): VisualizationSpec {
  return {
    ...base(theme),
    data: { values: points.filter((p) => p.sleepiness !== null) },
    mark: { type: 'line', color: theme.primary, strokeWidth: 2.5, interpolate: 'monotone',
      point: { color: theme.primary, filled: true, size: 60 } },
    encoding: {
      x: xEncoding(points),
      y: {
        field: 'sleepiness', type: 'quantitative', title: 'Sleepiness (1 = wide awake)',
        scale: { domain: [1, 7], reverse: true },
        axis: { values: [1, 2, 3, 4, 5, 6, 7] },
      },
      tooltip: [
        { field: 'date', title: 'Day' },
        { field: 'sleepiness', title: 'Average sleepiness', format: '.1f' },
      ],
    },
  } as VisualizationSpec;
}

/** 4. Feeling: daily average line chart with the five emojis on the y-axis (happiest at the top). */
export function feelingSpec(points: DayPoint[], theme: ChartTheme): VisualizationSpec {
  return {
    ...base(theme),
    data: { values: points.filter((p) => p.feeling !== null) },
    mark: { type: 'line', color: theme.primary, strokeWidth: 2.5, interpolate: 'monotone',
      point: { color: theme.primary, filled: true, size: 60 } },
    encoding: {
      x: xEncoding(points),
      y: {
        field: 'feeling', type: 'quantitative', title: null,
        scale: { domain: [1, 5] },
        axis: {
          values: [1, 2, 3, 4, 5], labelFontSize: 18,
          labelExpr: 'datum.value == 1 ? "😢" : datum.value == 2 ? "😟" : datum.value == 3 ? "😐" : datum.value == 4 ? "🙂" : "😄"',
        },
      },
      tooltip: [
        { field: 'date', title: 'Day' },
        { field: 'feeling', title: 'Average feeling (1-5)', format: '.1f' },
      ],
    },
  } as VisualizationSpec;
}

/** Same conversion as CLOCK_LABEL, in TypeScript (used for tooltips). */
function clockLabel(offset: number): string {
  const totalMinutes = Math.round(offset * 60) + 12 * 60;
  const hour24 = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return hour12 + ':' + minute.toString().padStart(2, '0') + (hour24 < 12 ? ' AM' : ' PM');
}
