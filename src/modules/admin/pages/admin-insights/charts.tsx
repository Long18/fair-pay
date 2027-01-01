import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Line, LineChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

export function Columns({
  rows,
  current,
  previous,
  percent = false,
}: {
  rows: { label: string; current: number | null; previous?: number }[];
  current: string;
  previous?: string;
  percent?: boolean;
}) {
  const config = {
    current: { label: current, color: "var(--primary)" },
    previous: { label: previous, color: "var(--muted-foreground)" },
  };
  return (
    <div>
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
      <ChartContainer config={config} className="h-56 w-full">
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
            width={percent ? 44 : 34}
            allowDecimals={false}
            domain={percent ? [0, 100] : [0, "auto"]}
            unit={percent ? "%" : ""}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          {previous && (
            <Bar
              dataKey="previous"
              fill="var(--color-previous)"
              opacity={0.38}
              radius={[3, 3, 0, 0]}
              maxBarSize={40}
              isAnimationActive={false}
            />
          )}
          <Bar
            dataKey="current"
            fill="var(--color-current)"
            unit={percent ? "%" : undefined}
            radius={[3, 3, 0, 0]}
            maxBarSize={40}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

export function TrendLine({ values }: { values: number[] }) {
  return (
    <ChartContainer config={{ value: { color: "var(--primary)" } }} className="h-[26px] w-20 max-w-full">
      <LineChart data={values.map((value) => ({ value }))}>
        <Line
          dataKey="value"
          stroke="var(--color-value)"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
