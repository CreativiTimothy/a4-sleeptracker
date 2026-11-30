import { Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import embed, { Result, VisualizationSpec } from 'vega-embed';

/*
 * Draws one Vega-Lite chart (the visualization grammar from the TypeScript & Data Visualization lecture).
 * The page builds the Vega-Lite spec (a JSON description of the chart) and this component renders it
 * with vega-embed. It re-draws whenever the spec changes, e.g. a new week or a theme change.
 */
@Component({
  selector: 'app-vega-chart',
  template: '<div #chart class="chart"></div>',
  styles: [':host { display: block; } .chart { width: 100%; }'],
})
export class VegaChartComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) spec!: VisualizationSpec;
  @ViewChild('chart', { static: true }) chartElement!: ElementRef<HTMLDivElement>;

  private view: Result | null = null;

  async ngOnChanges(): Promise<void> {
    this.view?.finalize(); // clean up the previous chart before drawing a new one
    try {
      this.view = await embed(this.chartElement.nativeElement, this.spec, {
        actions: false, // hide the "..." export menu
        renderer: 'svg', // SVG keeps emoji axis labels crisp
      });
    } catch (error) {
      console.error('Chart could not be drawn', error);
    }
  }

  ngOnDestroy(): void {
    this.view?.finalize();
  }
}
