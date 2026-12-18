"use client"

import * as React from "react"
import { Label, Pie, PieChart, Sector } from "recharts"
import { PieChart as PieChartIcon } from "lucide-react"
import type { PieSectorDataItem, PieSectorShapeProps } from "recharts/types/polar/Pie"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartStyle,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function ChartPieInteractive({
  data,
  title = "Status Distribution",
  description = "Current Article Statuses",
  centerLabel = "Articles",
}: {
  data: any[];
  title?: string;
  description?: string;
  centerLabel?: string;
}) {
  const id = "pie-interactive"
  
  // Check if dataset is empty or all zero or placeholder
  const isZeroOrPlaceholder = React.useMemo(() => {
    if (!data || data.length === 0) return true
    const total = data.reduce((acc, item) => acc + (Number(item?.value) || 0), 0)
    if (total === 0) return true
    if (data.every((item) => item?.isPlaceholder || item?.name?.startsWith("No "))) return true
    return false
  }, [data])

  // Create formatted data for Recharts, handling shadcn's 'fill' expectation
  const formattedData = React.useMemo(() => {
    if (!data || data.length === 0) {
      const placeholderName = `No ${centerLabel || "Articles"}`
      return [
        {
          name: placeholderName,
          status: placeholderName,
          value: 0,
          chartValue: 1,
          color: "#e2e8f0",
          fill: "#e2e8f0",
          isPlaceholder: true,
        },
      ]
    }

    if (isZeroOrPlaceholder) {
      return data.map((item) => ({
        ...item,
        status: item.name,
        value: 0,
        chartValue: 1,
        fill: item.color || "#e2e8f0",
        isPlaceholder: true,
      }))
    }

    return data.map((item, i) => ({
      ...item,
      status: item.name,
      value: Number(item.value) || 0,
      chartValue: Number(item.value) || 0,
      fill: item.color || `var(--chart-${(i % 5) + 1})`,
    }))
  }, [data, isZeroOrPlaceholder, centerLabel])

  const [activeStatus, setActiveStatus] = React.useState(formattedData[0]?.status || "")

  // Re-sync active status if data changes
  React.useEffect(() => {
    if (formattedData.length > 0 && !formattedData.find(d => d.status === activeStatus)) {
      setActiveStatus(formattedData[0].status)
    }
  }, [formattedData, activeStatus])

  const activeIndex = React.useMemo(() => {
    const idx = formattedData.findIndex((item) => item.status === activeStatus)
    return idx >= 0 ? idx : 0
  }, [activeStatus, formattedData])

  const statuses = React.useMemo(() => formattedData.map((item) => item.status), [formattedData])

  const currentLabel = React.useMemo(() => {
    const activeItem = formattedData[activeIndex]
    return isZeroOrPlaceholder
      ? (centerLabel || "Articles")
      : (activeItem?.status || activeItem?.name || centerLabel || "Articles")
  }, [formattedData, activeIndex, isZeroOrPlaceholder, centerLabel])

  // Dynamically generate chartConfig based on data
  const chartConfig = React.useMemo(() => {
    const config: Record<string, any> = {
      chartValue: { label: currentLabel },
      value: { label: currentLabel },
    }
    formattedData.forEach((item, i) => {
      config[item.status] = {
        label: item.status,
        color: item.color || item.fill || `var(--chart-${(i % 5) + 1})`,
      }
    })
    return config satisfies ChartConfig
  }, [formattedData, currentLabel])

  const renderPieShape = React.useCallback(
    ({ index, outerRadius = 0, ...props }: PieSectorShapeProps) => {
      if (index === activeIndex) {
        return (
          <g>
            <Sector {...props} outerRadius={outerRadius + 10} />
            <Sector
              {...props}
              outerRadius={outerRadius + 25}
              innerRadius={outerRadius + 12}
            />
          </g>
        )
      }

      return <Sector {...props} outerRadius={outerRadius} />
    },
    [activeIndex]
  )

  if (!formattedData.length) {
    return (
      <Card className="flex flex-col border-slate-200/60 shadow-sm h-full">
        <CardHeader className="flex-row items-start space-y-0 pb-0">
          <div className="grid gap-1">
            <CardTitle className="text-sm font-bold text-slate-800">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 items-center justify-center pb-6">
          <p className="text-sm text-slate-400 font-medium">No data available.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card data-chart={id} className="flex flex-col border-slate-200/60 shadow-sm h-full overflow-hidden">
      <ChartStyle id={id} config={chartConfig} />
      <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-4 space-y-0 p-4 sm:p-6 pb-2 sm:pb-0">
        <div className="grid gap-0.5 sm:gap-1 min-w-0">
          <CardTitle className="text-sm sm:text-base font-bold text-slate-800 tracking-tight">{title}</CardTitle>
          <CardDescription className="text-xs text-slate-500 leading-tight">{description}</CardDescription>
        </div>
        <Select value={activeStatus} onValueChange={setActiveStatus}>
          <SelectTrigger
            className="w-full sm:w-[140px] sm:ml-auto h-8 sm:h-7 rounded-lg pl-2.5 text-xs font-semibold shrink-0 cursor-pointer"
            aria-label="Select a value"
          >
            <SelectValue placeholder="Select status" />
          </SelectTrigger>
          <SelectContent align="end" className="rounded-xl">
            {statuses.map((key) => {
              const config = chartConfig[key]
              if (!config) return null

              return (
                <SelectItem
                  key={key}
                  value={key}
                  className="rounded-lg [&_span]:flex cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span
                      className="flex h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: config.color }}
                    />
                    {config?.label}
                  </div>
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="flex flex-1 justify-center pb-0 min-h-[260px] sm:min-h-[300px]">
        {isZeroOrPlaceholder ? (
          <div className="flex flex-col items-center justify-center w-full py-8 text-center">
            <div className="w-24 h-24 rounded-full border-2 border-dashed border-slate-200 dark:border-[#2A313B] bg-slate-50/70 dark:bg-[#1C222B]/60 flex items-center justify-center mb-3">
              <PieChartIcon className="w-8 h-8 text-slate-400 dark:text-[#77818E]" />
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-[#F3F5F7]">
              No {centerLabel.toLowerCase()} in pipeline
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#77818E] mt-1 max-w-[200px]">
              Status distribution will appear here once items are recorded.
            </p>
          </div>
        ) : (
        <ChartContainer
          id={id}
          config={chartConfig}
          className="mx-auto aspect-square w-full max-w-[300px] min-h-[220px]"
        >
          <PieChart>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, name, item) => (
                    <div className="flex w-full items-center justify-between gap-4">
                      <div className="flex items-center gap-1.5">
                        <div
                          className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                          style={{
                            backgroundColor:
                              item.payload?.fill ||
                              item.color ||
                              item.payload?.color ||
                              "#e2e8f0",
                          }}
                        />
                        <span className="text-muted-foreground">{name}</span>
                      </div>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {isZeroOrPlaceholder
                          ? "0"
                          : Number(item.payload?.value ?? value).toLocaleString()}
                      </span>
                    </div>
                  )}
                />
              }
            />
            <Pie
              data={formattedData}
              dataKey="chartValue"
              nameKey="status"
              innerRadius={60}
              strokeWidth={5}
              shape={renderPieShape}
              onClick={(entry: any) => {
                const statusName = entry?.status || entry?.name || entry?.payload?.status || entry?.payload?.name
                if (statusName) {
                  setActiveStatus(statusName)
                }
              }}
            >
              <Label
                content={({ viewBox }) => {
                  if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                    const displayValue = isZeroOrPlaceholder
                      ? 0
                      : (formattedData[activeIndex]?.value ?? 0)
                    const activeItem = formattedData[activeIndex]
                    const subLabel = isZeroOrPlaceholder
                      ? (centerLabel || "Articles")
                      : (activeItem?.status || activeItem?.name || centerLabel || "Articles")
                    return (
                      <text
                        x={viewBox.cx}
                        y={viewBox.cy}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        aria-label={`${Number(displayValue).toLocaleString()} ${subLabel}`}
                      >
                        <tspan
                          x={viewBox.cx}
                          y={(viewBox.cy || 0) - 2}
                          className="fill-foreground text-3xl font-bold"
                        >
                          {Number(displayValue).toLocaleString()}
                        </tspan>
                        <tspan
                          x={viewBox.cx}
                          y={(viewBox.cy || 0) + 22}
                          className="fill-muted-foreground text-xs font-semibold"
                        >
                          {subLabel}
                        </tspan>
                      </text>
                    )
                  }
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
