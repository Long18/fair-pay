import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { DURATION_MS, useReducedMotion } from "@/lib/motion";

export function Columns({
  rows,
  current,
  previous,
  format = String,
  max,
}: {
  rows: { label: string; current: number | null; previous?: number | null }[];
  current: string;
  previous?: string;
  /** How a value reads on the axis and in the tooltip. */
  format?: (value: number) => string;
  max?: number;
}) {
  const reducedMotion = useReducedMotion();
  const motion = { isAnimationActive: !reducedMotion, animationDuration: DURATION_MS.normal };
  const config = {
    current: { label: current, color: "var(--primary)" },
    previous: { label: previous, color: "var(--muted-foreground)" },
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {previous && (
        <div className="mb-3 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          <span>
            <i className="mr-1.5 inline-block size-2 rounded-sm bg-primary" />
            {current}
          </span>
          <span>
            <i className="mr-1.5 inline-block size-2 rounded-sm bg-muted-foreground/40" />
            {previous}
          </span>
        </div>
      )}
      <ChartContainer config={config} className="aspect-auto h-56 min-h-0 w-full lg:h-auto lg:flex-1">
        <BarChart
          data={rows}
          barGap={1}
          barCategoryGap="15%"
          margin={{ top: 8, right: 6, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={20} tickMargin={8} />
          <YAxis
            axisLine={false}
            tickLine={false}
            width="auto"
            allowDecimals={false}
            domain={[0, max ?? "auto"]}
            tickFormatter={format}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <>
                    <span className="text-muted-foreground">{name === "previous" ? previous : current}</span>
                    <span className="ml-auto font-medium tabular-nums">{format(Number(value))}</span>
                  </>
                )}
              />
            }
          />
          {previous && (
            <Bar
              dataKey="previous"
              fill="var(--color-previous)"
              opacity={0.38}
              radius={[3, 3, 0, 0]}
              maxBarSize={40}
              {...motion}
            />
          )}
          <Bar
            dataKey="current"
            fill="var(--color-current)"
            radius={[3, 3, 0, 0]}
            maxBarSize={40}
            {...motion}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
