"use client"

import { TrendingUp } from "lucide-react"
import { CartesianGrid, LabelList, Line, LineChart, XAxis } from "recharts"
import { useTheme } from "@/context/ThemeContext"

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

export function ChartLineLabelCustom({ data, title = "Monthly Articles Trend", description = "Last 6 Months" }: { data: any[], title?: string, description?: string }) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"
  
  // Format data for Recharts, optionally calculating trends
  const formattedData = data.map((d, i) => ({
    ...d,
    fill: `var(--chart-${(i % 5) + 1})`
  }))

  const chartConfig = {
    articles: {
      label: "Articles",
      color: isDark ? "#35C98A" : "#10b981",
    },
  } satisfies ChartConfig

  return (
    <Card className="flex flex-col border-slate-200 dark:border-[#2A313B] dark:bg-[#15191F] shadow-2xs h-full overflow-hidden">
      <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
        <CardTitle className="text-sm sm:text-base font-bold text-slate-800 dark:text-[#F3F5F7] tracking-tight">{title}</CardTitle>
        <CardDescription className="text-xs text-slate-500 dark:text-[#77818E]">{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 p-2 sm:p-6 sm:pt-0 pb-2">
        <ChartContainer config={chartConfig} className="w-full min-h-[220px] sm:min-h-[260px] h-[220px] sm:h-[260px]">
          <LineChart
            accessibilityLayer
            data={formattedData}
            margin={{
              top: 24,
              left: 12,
              right: 12,
              bottom: 12
            }}
          >
            <CartesianGrid vertical={false} stroke={isDark ? "#2A313B" : "#f1f5f9"} strokeDasharray="3 3" />
            <XAxis 
              dataKey="month" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fontSize: 11, fill: isDark ? "#77818E" : "#94a3b8" }} 
              dy={10} 
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  indicator="line"
                  nameKey="articles"
                  hideLabel
                />
              }
            />
            <Line
              dataKey="articles"
              type="natural"
              stroke="var(--color-articles)"
              strokeWidth={3}
              dot={{
                fill: "var(--color-articles)",
                strokeWidth: 2,
                r: 4
              }}
              activeDot={{
                r: 6,
                stroke: "#fff",
                strokeWidth: 2
              }}
            >
              <LabelList
                position="top"
                offset={12}
                className="fill-foreground font-bold"
                fontSize={12}
                dataKey="articles"
              />
            </Line>
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
