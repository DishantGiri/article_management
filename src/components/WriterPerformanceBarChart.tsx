"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTheme } from "@/context/ThemeContext";

interface WriterPerformanceBarChartProps {
  data: { name: string; completed: number }[];
  layout?: "horizontal" | "vertical";
}

export default function WriterPerformanceBarChart({
  data,
  layout = "horizontal",
}: WriterPerformanceBarChartProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const gridStroke = isDark ? "#2A313B" : "#f1f5f9";
  const tickColor = isDark ? "#77818E" : "#64748b";
  const labelColor = isDark ? "#A3ACB8" : "#475569";
  const barFill = isDark ? "#8EAAC4" : "#6D8196";
  const cursorFill = isDark ? "rgba(28, 34, 43, 0.7)" : "#f8fafc";
  const tooltipStyle = isDark
    ? {
        backgroundColor: "#1C222B",
        borderRadius: "12px",
        border: "1px solid #2A313B",
        color: "#F3F5F7",
        boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.45)",
      }
    : {
        backgroundColor: "#ffffff",
        borderRadius: "12px",
        border: "1px solid #e2e8f0",
        color: "#0f172a",
        boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.05)",
      };

  if (layout === "vertical") {
    return (
      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={1} initialDimension={{ width: 320, height: 220 }}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
          <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
          <YAxis
            type="category"
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: labelColor, fontWeight: 600 }}
          />
          <Tooltip
            cursor={{ fill: cursorFill }}
            contentStyle={tooltipStyle}
            labelStyle={{ color: isDark ? "#F3F5F7" : "#0f172a", fontWeight: 700 }}
            itemStyle={{ color: isDark ? "#A7BED3" : "#475569" }}
          />
          <Bar dataKey="completed" fill={barFill} radius={[0, 6, 6, 0]} barSize={22} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={1} initialDimension={{ width: 320, height: 220 }}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: labelColor }} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
        <Tooltip
          cursor={{ fill: cursorFill }}
          contentStyle={tooltipStyle}
          labelStyle={{ color: isDark ? "#F3F5F7" : "#0f172a", fontWeight: 700 }}
          itemStyle={{ color: isDark ? "#A7BED3" : "#475569" }}
        />
        <Bar dataKey="completed" fill={barFill} radius={[4, 4, 0, 0]} barSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}
