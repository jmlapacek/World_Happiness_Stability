const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const outputDir = path.join(root, "plots");
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "data.js"), "utf8"), context);

const data = context.window.HAPPINESS_DATA;
const years = [2015, 2016, 2017, 2018, 2019];
const palette = {
  background: "#FFFBEA",
  data: "#4A4A4A",
  highlight: "#2C7BE5",
  grid: "#E6E6E6",
  muted: "#6B6B6B",
  axis: "#D0D0D0",
  ink: "#262626",
};

function escape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function hashText(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function scaleLinear(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

function scalePoint(domain, range, padding = 0) {
  const [r0, r1] = range;
  const count = domain.length - 1 + padding * 2;
  const step = (r1 - r0) / count;
  const lookup = new Map(
    domain.map((value, index) => [value, r0 + step * (padding + index)]),
  );
  return (value) => lookup.get(value);
}

function dotOffset(d, width) {
  const maxOffset = Math.min(26, Math.max(10, width * 0.027));
  const seed = hashText(`${d.country}-${d.year}`);
  const direction = seed % 2 === 0 ? 1 : -1;
  const distance = ((seed % 1000) / 1000) ** 0.65;
  return direction * distance * maxOffset;
}

function extent(values) {
  return [Math.min(...values), Math.max(...values)];
}

function baseSvg(content, description) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700" role="img" aria-label="${escape(
    description,
  )}">
  <rect width="1000" height="700" fill="${palette.background}"/>
  ${content}
</svg>
`;
}

function text({ x, y, value, anchor = "middle", fill = palette.muted, size = 16, weight = 400, extra = "" }) {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" font-size="${size}" font-weight="${weight}" font-family="Inter, Arial, sans-serif" ${extra}>${escape(
    value,
  )}</text>`;
}

function distributionSvg() {
  const margin = { top: 60, right: 48, bottom: 86, left: 78 };
  const innerWidth = 1000 - margin.left - margin.right;
  const innerHeight = 700 - margin.top - margin.bottom;
  const x = scalePoint(years, [0, innerWidth], 0.22);
  const y = scaleLinear([2, 8], [innerHeight, 0]);
  const medians = years.map((year) => [
    year,
    median(data.filter((d) => d.year === year).map((d) => d.score)),
  ]);

  const grid = [2, 3, 4, 5, 6, 7, 8]
    .map(
      (tick) =>
        `<line x1="0" x2="${innerWidth}" y1="${y(tick)}" y2="${y(
          tick,
        )}" stroke="${palette.grid}" stroke-width="1" opacity="0.58"/>`,
    )
    .join("\n");

  const dots = data
    .map((d) => {
      const cx = x(d.year) + dotOffset(d, innerWidth);
      return `<circle cx="${cx.toFixed(2)}" cy="${y(d.score).toFixed(
        2,
      )}" r="3.1" fill="${palette.data}" fill-opacity="0.34" stroke="${
        palette.background
      }" stroke-opacity="0.62" stroke-width="0.35">
  <title>${escape(d.country)} ${d.year}: ${d.score.toFixed(3)}</title>
</circle>`;
    })
    .join("\n");

  const medianMarks = medians
    .map(
      ([year, score]) =>
        `<line x1="${(x(year) - 28).toFixed(2)}" x2="${(x(year) + 28).toFixed(
          2,
        )}" y1="${y(score).toFixed(2)}" y2="${y(score).toFixed(
          2,
        )}" stroke="${palette.highlight}" stroke-width="3" stroke-linecap="round"/>`,
    )
    .join("\n");

  const xAxis = years
    .map((year) => text({ x: x(year), y: innerHeight + 30, value: year }))
    .join("\n");
  const yAxis = [2, 4, 6, 8]
    .map((tick) =>
      text({ x: -14, y: y(tick) + 5, value: tick.toFixed(1), anchor: "end" }),
    )
    .join("\n");

  return baseSvg(
    `<g transform="translate(${margin.left},${margin.top})">
  ${text({
    x: innerWidth / 2,
    y: -22,
    value: "Global Happiness Score Median by Year",
    fill: palette.ink,
    size: 22,
    weight: 750,
  })}
  ${grid}
  <line x1="0" x2="${innerWidth}" y1="${innerHeight}" y2="${innerHeight}" stroke="${palette.axis}"/>
  <line x1="0" x2="0" y1="0" y2="${innerHeight}" stroke="${palette.axis}"/>
  ${dots}
  ${medianMarks}
  ${xAxis}
  ${yAxis}
  ${text({ x: innerWidth / 2, y: innerHeight + 68, value: "Year", weight: 650 })}
  ${text({
    x: -innerHeight / 2,
    y: -52,
    value: "Happiness Score",
    weight: 650,
    extra: 'transform="rotate(-90)"',
  })}
</g>`,
    "Global Happiness Score Median by Year.",
  );
}

function countryStats() {
  const groups = new Map();
  for (const d of data) {
    if (!groups.has(d.country)) groups.set(d.country, []);
    groups.get(d.country).push(d);
  }

  const rows = [...groups.entries()]
    .map(([country, values]) => {
      if (new Set(values.map((d) => d.year)).size !== years.length) return null;
      const scores = values.map((d) => d.score);
      const averageScore = mean(scores);
      const movement = mean(scores.map((score) => (score - averageScore) ** 2));
      return {
        country,
        gdp: mean(values.map((d) => d.gdp)),
        social: mean(values.map((d) => d.social)),
        score: averageScore,
        movement,
        changeAmount: Math.sqrt(movement),
        stabilityValue: 1 / Math.sqrt(movement + 0.002),
      };
    })
    .filter(Boolean);

  const stabilityRange = extent(rows.map((d) => d.stabilityValue));
  const stabilityScore = scaleLinear(stabilityRange, [0, 100]);
  rows.forEach((d) => {
    d.stability = Math.round(stabilityScore(d.stabilityValue));
  });
  return rows;
}

function variationSvg() {
  const stats = countryStats().sort((a, b) => a.changeAmount - b.changeAmount);
  const mostStable = stats.slice(0, 3);
  const mostVariable = stats.slice(-3).reverse();
  const highlighted = new Set(
    [...mostStable, ...mostVariable].map((d) => d.country),
  );
  const margin = { top: 76, right: 62, bottom: 86, left: 90 };
  const innerWidth = 1000 - margin.left - margin.right;
  const innerHeight = 700 - margin.top - margin.bottom;
  const maxChange = Math.max(...stats.map((d) => d.changeAmount));
  const x = scaleLinear([0, Math.ceil(maxChange * 10) / 10], [0, innerWidth]);
  const band = innerHeight / stats.length;
  const barHeight = Math.max(2, band * 0.72);

  const grid = [0, 0.2, 0.4, 0.6, 0.8]
    .map(
      (tick) =>
        `<line x1="${x(tick)}" x2="${x(tick)}" y1="0" y2="${innerHeight}" stroke="${palette.grid}" stroke-width="1" opacity="0.58"/>`,
    )
    .join("\n");

  const yFor = (country) =>
    stats.findIndex((d) => d.country === country) * band + band / 2;

  const bars = stats
    .map((d, index) => {
      const y = index * band + (band - barHeight) / 2;
      const isHighlighted = highlighted.has(d.country);
      return `<rect x="0" y="${y.toFixed(2)}" width="${x(d.changeAmount).toFixed(
        2,
      )}" height="${barHeight.toFixed(2)}" fill="${
        isHighlighted ? palette.highlight : "#4A4650"
      }" opacity="${isHighlighted ? 1 : 0.66}">
  <title>${escape(d.country)} Change amount: ${d.changeAmount.toFixed(
        3,
      )}, Typical happiness score: ${d.score.toFixed(3)}</title>
</rect>`;
    })
    .join("\n");

  function annotation({ title, rows, xText, yText, side }) {
    const anchor = side === "right" ? "end" : "start";
    const lineStartOffset = side === "right" ? 6 : -6;
    const lineEndOffset = side === "left" ? 2 : 5;

    const labelLines = rows
      .map((d, index) => {
        const labelY = yText + 23 + index * 19;
        const barX = x(d.changeAmount);
        const barY = yFor(d.country);
        return `${text({
          x: xText,
          y: labelY,
          value: d.country,
          anchor,
          fill: palette.highlight,
          size: 16,
        })}
<path d="M${xText + lineStartOffset},${labelY - 5} L${barX + lineEndOffset},${barY}" fill="none" stroke="${palette.highlight}" stroke-width="1"/>`;
      })
      .join("\n");

    return `${text({
      x: xText,
      y: yText,
      value: title,
      anchor,
      fill: palette.highlight,
      size: 17,
      weight: 750,
    })}
${labelLines}`;
  }

  const xTicks = [0, 0.2, 0.4, 0.6, 0.8]
    .map((tick) => text({ x: x(tick), y: innerHeight + 30, value: tick.toFixed(1) }))
    .join("\n");

  return baseSvg(
    `<g transform="translate(${margin.left},${margin.top})">
  ${text({ x: innerWidth / 2, y: -34, value: "How Much Happiness Scores", fill: palette.ink, size: 22, weight: 750 })}
  ${text({ x: innerWidth / 2, y: -8, value: "Change Over Time", fill: palette.ink, size: 22, weight: 750 })}
  ${grid}
  <line x1="0" x2="${innerWidth}" y1="${innerHeight}" y2="${innerHeight}" stroke="${palette.axis}"/>
  ${bars}
  ${xTicks}
  ${text({ x: innerWidth / 2, y: innerHeight + 68, value: "Amount of change in happiness score", weight: 650 })}
  ${text({
    x: -innerHeight / 2,
    y: -62,
    value: "Countries (ranked by stability)",
    weight: 650,
    extra: 'transform="rotate(-90)"',
  })}
  ${annotation({
    title: "Most stable",
    rows: mostStable,
    xText: innerWidth * 0.36,
    yText: innerHeight * 0.12,
    side: "left",
  })}
  ${annotation({
    title: "Most variable",
    rows: mostVariable,
    xText: innerWidth * 0.64,
    yText: innerHeight * 0.72,
    side: "right",
  })}
</g>`,
    "How Much Happiness Scores Change Over Time.",
  );
}

function bubbleSvg({
  xKey,
  xLabel,
  titleLines,
  tooltipLabel,
  outputDescription,
}) {
  const stats = countryStats();
  const stabilityRange = extent(stats.map((d) => d.stabilityValue));
  const xRange = extent(stats.map((d) => d[xKey]));
  const margin = { top: 88, right: 184, bottom: 86, left: 78 };
  const innerWidth = 1000 - margin.left - margin.right;
  const innerHeight = 700 - margin.top - margin.bottom;
  const x = scaleLinear(
    [Math.floor(xRange[0] * 10) / 10, Math.ceil(xRange[1] * 10) / 10],
    [0, innerWidth],
  );
  const y = scaleLinear([3, 9], [innerHeight, 0]);
  const radius = scaleLinear(stabilityRange, [4, 26]);
  const labeled = new Set([
    "Belgium",
    "New Zealand",
    "Saudi Arabia",
    "Iceland",
    "Benin",
    "Ivory Coast",
    "Togo",
  ]);
  const labelOffsets = {
    Belgium: { x: 10, y: -4, anchor: "start" },
    "New Zealand": { x: 10, y: -28, anchor: "start" },
    "Saudi Arabia": { x: -8, y: -18, anchor: "end" },
    Iceland: { x: 58, y: 19, anchor: "start" },
    Benin: { x: 8, y: 8, anchor: "start" },
    "Ivory Coast": { x: 8, y: 30, anchor: "start" },
    Togo: { x: 8, y: 18, anchor: "start" },
  };

  const grid = [3, 4, 5, 6, 7, 8, 9]
    .map(
      (tick) =>
        `<line x1="0" x2="${innerWidth}" y1="${y(tick)}" y2="${y(
          tick,
        )}" stroke="${palette.grid}" stroke-width="1" opacity="0.58"/>`,
    )
    .join("\n");

  const bubbles = stats
    .map(
      (d) =>
        `<circle cx="${x(d[xKey]).toFixed(2)}" cy="${y(d.score).toFixed(
          2,
        )}" r="${radius(d.stabilityValue).toFixed(2)}" fill="${
          palette.data
        }" fill-opacity="0.36" stroke="${palette.background}" stroke-opacity="0.8" stroke-width="1">
  <title>${escape(d.country)} ${tooltipLabel}: ${d[xKey].toFixed(3)}, Happiness Score: ${d.score.toFixed(
          3,
        )}, Stability: ${d.stability}/100</title>
</circle>`,
    )
    .join("\n");

  const labels = stats
    .filter((d) => labeled.has(d.country))
    .map((d) => {
      const offset = labelOffsets[d.country];
      const direction = offset.anchor === "end" ? -1 : 1;
      const labelX = x(d[xKey]) + direction * radius(d.stabilityValue) + offset.x;
      const labelY = y(d.score) + offset.y + 5;
      return text({
        x: labelX.toFixed(2),
        y: labelY.toFixed(2),
        value: d.country,
        anchor: offset.anchor,
        fill: palette.highlight,
        size: 16,
        weight: 700,
        extra: `paint-order="stroke" stroke="${palette.background}" stroke-width="4" stroke-linejoin="round"`,
      });
    })
    .join("\n");

  const tickStart = Math.ceil(xRange[0] * 2) / 2;
  const tickEnd = Math.floor(xRange[1] * 2) / 2;
  const xTicksArray = [];
  for (let tick = tickStart; tick <= tickEnd + 0.001; tick += 0.5) {
    xTicksArray.push(tick);
  }
  const xTicks = xTicksArray
    .map((tick) => text({ x: x(tick), y: innerHeight + 30, value: tick.toFixed(1) }))
    .join("\n");
  const yTicks = [3, 4, 5, 6, 7, 8, 9]
    .map((tick) => text({ x: -14, y: y(tick) + 5, value: tick.toFixed(1), anchor: "end" }))
    .join("\n");

  return baseSvg(
    `<g transform="translate(${margin.left},${margin.top})">
  ${text({ x: 0, y: -56, value: titleLines[0], fill: palette.ink, size: 22, weight: 750, anchor: "start" })}
  ${text({
    x: 0,
    y: -30,
    value: titleLines[1],
    fill: palette.ink,
    size: 22,
    weight: 750,
    anchor: "start",
  })}
  ${grid}
  <line x1="0" x2="${innerWidth}" y1="${innerHeight}" y2="${innerHeight}" stroke="${palette.axis}"/>
  <line x1="0" x2="0" y1="0" y2="${innerHeight}" stroke="${palette.axis}"/>
  ${bubbles}
  ${labels}
  ${xTicks}
  ${yTicks}
  ${text({ x: innerWidth / 2, y: innerHeight + 68, value: xLabel, weight: 650 })}
  ${text({
    x: -innerHeight / 2,
    y: -52,
    value: "Happiness score",
    weight: 650,
    extra: 'transform="rotate(-90)"',
  })}
  <g transform="translate(12,12)" font-family="Inter, Arial, sans-serif">
    ${text({
      x: 0,
      y: 0,
      value: "Bubble size = stability (more stable = larger)",
      anchor: "start",
      weight: 650,
      size: 16,
    })}
    <circle cx="10" cy="34" r="5" fill="none" stroke="${palette.data}" stroke-opacity="0.7" stroke-width="1.4"/>
    <circle cx="150" cy="34" r="18" fill="none" stroke="${palette.data}" stroke-opacity="0.7" stroke-width="1.4"/>
    ${text({ x: 22, y: 39, value: "more variation", anchor: "start", size: 16 })}
    ${text({ x: 174, y: 39, value: "more stable", anchor: "start", size: 16 })}
  </g>
</g>`,
    outputDescription,
  );
}

fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, "01-global-happiness-median-by-year.svg"), distributionSvg());
fs.writeFileSync(
  path.join(outputDir, "02-happiness-change-over-time-bars.svg"),
  variationSvg(),
);
fs.writeFileSync(
  path.join(outputDir, "03-gdp-happiness-stability-bubble.svg"),
  bubbleSvg({
    xKey: "gdp",
    xLabel: "GDP per capita",
    titleLines: ["Influence of GDP on", "Happiness Index Stability"],
    tooltipLabel: "GDP",
    outputDescription: "Influence of GDP on Happiness Index Stability.",
  }),
);
fs.writeFileSync(
  path.join(outputDir, "04-social-support-happiness-stability-bubble.svg"),
  bubbleSvg({
    xKey: "social",
    xLabel: "Social support",
    titleLines: ["Influence of Social Support on", "Happiness Index Stability"],
    tooltipLabel: "Social Support",
    outputDescription: "Influence of Social Support on Happiness Index Stability.",
  }),
);

console.log(outputDir);
