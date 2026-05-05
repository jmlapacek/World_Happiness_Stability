const data = window.HAPPINESS_DATA;
const distributionChart = d3.select("#distribution-chart");
const variationChart = d3.select("#variation-chart");
const bubbleChart = d3.select("#bubble-chart");
const socialBubbleChart = d3.select("#social-bubble-chart");
const tooltip = d3.select("#tooltip");

const years = [2015, 2016, 2017, 2018, 2019];
const medians = d3.rollups(
  data,
  (values) => d3.median(values, (d) => d.score),
  (d) => d.year,
);
const countryStats = d3
  .groups(data, (d) => d.country)
  .map(([country, values]) => {
    const observedYears = new Set(values.map((d) => d.year));
    if (observedYears.size !== years.length) return null;

    const scores = values.map((d) => d.score);
    const averageScore = d3.mean(scores);
    const movement = d3.mean(scores, (score) => (score - averageScore) ** 2);

    return {
      country,
      gdp: d3.mean(values, (d) => d.gdp),
      social: d3.mean(values, (d) => d.social),
      score: averageScore,
      movement,
      changeAmount: Math.sqrt(movement),
      stabilityValue: 1 / Math.sqrt(movement + 0.002),
    };
  })
  .filter(
    (d) =>
      d &&
      Number.isFinite(d.gdp) &&
      Number.isFinite(d.social) &&
      Number.isFinite(d.score),
  );

const stabilityExtent = d3.extent(countryStats, (d) => d.stabilityValue);
const stabilityScale = d3
  .scaleLinear()
  .domain(stabilityExtent)
  .range([0, 100]);

countryStats.forEach((d) => {
  d.stability = Math.round(stabilityScale(d.stabilityValue));
});

const stabilityRanked = [...countryStats].sort((a, b) => b.stabilityValue - a.stabilityValue);
const variationRanked = [...countryStats].sort((a, b) =>
  d3.ascending(a.changeAmount, b.changeAmount),
);
const mostStable = variationRanked.slice(0, 3);
const mostVariable = variationRanked.slice(-3).reverse();
const variationHighlights = new Set(
  [...mostStable, ...mostVariable].map((d) => d.country),
);
const labeledCountries = new Set([
  ...stabilityRanked.slice(0, 5).map((d) => d.country),
  ...stabilityRanked.slice(-5).map((d) => d.country),
]);
["Algeria", "Ecuador", "Venezuela"].forEach((country) => {
  labeledCountries.delete(country);
});
const labelOffsets = {
  Belgium: { x: 10, y: -4, anchor: "start" },
  "New Zealand": { x: 10, y: -28, anchor: "start" },
  "Saudi Arabia": { x: -8, y: -18, anchor: "end" },
  Ecuador: { x: -8, y: 10, anchor: "end" },
  Iceland: { x: 58, y: 19, anchor: "start" },
  Venezuela: { x: 8, y: 2, anchor: "start" },
  Benin: { x: 8, y: 8, anchor: "start" },
  "Ivory Coast": { x: 8, y: 30, anchor: "start" },
  Togo: { x: 8, y: 18, anchor: "start" },
  Algeria: { x: 8, y: -18, anchor: "start" },
};

let resizeTimer;

function hashText(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function dotOffset(d, width) {
  const maxOffset = Math.min(26, Math.max(10, width * 0.027));
  const seed = hashText(`${d.country}-${d.year}`);
  const direction = seed % 2 === 0 ? 1 : -1;
  const distance = ((seed % 1000) / 1000) ** 0.65;
  return direction * distance * maxOffset;
}

function dimensions(container) {
  const bounds = container.node().getBoundingClientRect();
  const width = bounds.width;
  const height = bounds.height;
  return {
    width,
    height,
    margin: {
      top: 16,
      right: width < 640 ? 18 : 32,
      bottom: 42,
      left: width < 640 ? 38 : 52,
    },
  };
}

function setupSvg(container, margin, width, height) {
  container.selectAll("*").remove();
  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("aria-hidden", "true");

  return svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);
}

function showTooltip(event, d, x, y, radius, content) {
  d3.select(event.currentTarget.ownerSVGElement)
    .select(".hover-point")
    .attr("cx", x)
    .attr("cy", y)
    .attr("r", radius);

  tooltip
    .classed("is-visible", true)
    .style("left", `${event.clientX}px`)
    .style("top", `${event.clientY}px`)
    .html(content);
}

function hideTooltip(event) {
  d3.select(event.currentTarget.ownerSVGElement).select(".hover-point").attr("r", 0);
  tooltip.classed("is-visible", false);
}

function drawDistribution() {
  const { width, height, margin } = dimensions(distributionChart);
  margin.top = width < 640 ? 44 : 46;
  margin.bottom = width < 640 ? 66 : 70;
  margin.left = width < 640 ? 50 : 64;

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const dotRadius = width < 640 ? 2.4 : 3.1;
  const plot = setupSvg(distributionChart, margin, width, height);

  const x = d3.scalePoint().domain(years).range([0, innerWidth]).padding(0.22);
  const y = d3.scaleLinear().domain([2, 8]).nice().range([innerHeight, 0]);

  plot
    .append("text")
    .attr("class", "chart-title")
    .attr("x", innerWidth / 2)
    .attr("y", -18)
    .attr("text-anchor", "middle")
    .text("Global Happiness Score Median by Year");

  plot
    .append("g")
    .attr("class", "grid")
    .call(
      d3
        .axisLeft(y)
        .tickValues([2, 3, 4, 5, 6, 7, 8])
        .tickSize(-innerWidth)
        .tickFormat(""),
    )
    .call((g) => g.select(".domain").remove());

  plot
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickSizeOuter(0));

  plot
    .append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).tickValues([2, 4, 6, 8]).tickSizeOuter(0));

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 52)
    .attr("text-anchor", "middle")
    .text("Year");

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", width < 640 ? -36 : -46)
    .attr("text-anchor", "middle")
    .text("Happiness Score");

  plot
    .append("g")
    .attr("class", "dot-columns")
    .selectAll("circle")
    .data(data)
    .join("circle")
    .attr("class", "country-dot")
    .attr("cx", (d) => x(d.year) + dotOffset(d, innerWidth))
    .attr("cy", (d) => y(d.score))
    .attr("r", dotRadius);

  plot
    .append("g")
    .selectAll("line")
    .data(medians)
    .join("line")
    .attr("class", "median-marker")
    .attr("x1", ([year]) => x(year) - Math.min(28, innerWidth * 0.035))
    .attr("x2", ([year]) => x(year) + Math.min(28, innerWidth * 0.035))
    .attr("y1", ([, median]) => y(median))
    .attr("y2", ([, median]) => y(median));

  plot.append("circle").attr("class", "hover-point").attr("r", 0);

  const plottedData = data.map((d) => ({
    ...d,
    cx: x(d.year) + dotOffset(d, innerWidth),
    cy: y(d.score),
  }));
  const delaunay = d3.Delaunay.from(
    plottedData,
    (d) => d.cx,
    (d) => d.cy,
  );

  plot
    .append("rect")
    .attr("class", "hit-area")
    .attr("width", innerWidth)
    .attr("height", innerHeight)
    .attr("fill", "transparent")
    .on("pointerenter pointermove", (event) => {
      const [mx, my] = d3.pointer(event);
      const d = plottedData[delaunay.find(mx, my)];
      showTooltip(
        event,
        d,
        d.cx,
        d.cy,
        dotRadius + 1.5,
        `<strong>${d.country}</strong><span>${d.year}</span><br><span>Happiness Score: ${d.score.toFixed(
          3,
        )}</span>`,
      );
    })
    .on("pointerleave", hideTooltip);
}

function drawVariationBars() {
  const { width, height, margin } = dimensions(variationChart);
  margin.top = width < 640 ? 60 : 58;
  margin.right = width < 640 ? 30 : 44;
  margin.bottom = width < 640 ? 66 : 70;
  margin.left = width < 640 ? 58 : 76;

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const plot = setupSvg(variationChart, margin, width, height);
  const barData = variationRanked;

  const x = d3
    .scaleLinear()
    .domain([0, d3.max(barData, (d) => d.changeAmount)])
    .nice()
    .range([0, innerWidth]);
  const y = d3
    .scaleBand()
    .domain(barData.map((d) => d.country))
    .range([0, innerHeight])
    .paddingInner(0.18);

  const title = plot
    .append("text")
    .attr("class", "chart-title")
    .attr("x", innerWidth / 2)
    .attr("y", -24)
    .attr("text-anchor", "middle");
  title.append("tspan").attr("x", innerWidth / 2).text("How Much Happiness Scores");
  title
    .append("tspan")
    .attr("x", innerWidth / 2)
    .attr("dy", "1.2em")
    .text("Change Over Time");

  plot
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(
      d3
        .axisBottom(x)
        .ticks(width < 640 ? 4 : 5)
        .tickSize(-innerHeight)
        .tickFormat(""),
    )
    .call((g) => g.select(".domain").remove());

  plot
    .append("g")
    .selectAll("rect")
    .data(barData)
    .join("rect")
    .attr("class", (d) =>
      variationHighlights.has(d.country)
        ? "variation-bar is-highlighted"
        : "variation-bar",
    )
    .attr("x", 0)
    .attr("y", (d) => y(d.country))
    .attr("width", (d) => x(d.changeAmount))
    .attr("height", Math.max(1.5, y.bandwidth()));

  plot
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(width < 640 ? 4 : 5).tickSizeOuter(0));

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 52)
    .attr("text-anchor", "middle")
    .text("Amount of change in happiness score");

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", width < 640 ? -46 : -58)
    .attr("text-anchor", "middle")
    .text("Countries (ranked by stability)");

  plot.append("circle").attr("class", "hover-point").attr("r", 0);

  const hoverData = barData.map((d) => ({
    ...d,
    cx: x(d.changeAmount),
    cy: y(d.country) + y.bandwidth() / 2,
  }));
  const delaunay = d3.Delaunay.from(
    hoverData,
    (d) => d.cx,
    (d) => d.cy,
  );

  function annotateGroup({ title, rows, xText, yText, side }) {
    const group = plot.append("g");
    const anchor = side === "right" ? "end" : "start";
    const lineStartOffset = side === "right" ? 6 : -6;
    const lineEndOffset = side === "left" ? 2 : 5;

    group
      .append("text")
      .attr("class", "annotation-title")
      .attr("x", xText)
      .attr("y", yText)
      .attr("text-anchor", anchor)
      .text(title);

    rows.forEach((d, index) => {
      const labelY = yText + 19 + index * 16;
      const barX = x(d.changeAmount);
      const barY = y(d.country) + y.bandwidth() / 2;
      const labelX = xText;
      const connectorStartX = labelX + lineStartOffset;
      const connectorEndX = barX + lineEndOffset;

      group
        .append("text")
        .attr("class", "annotation-text")
        .attr("x", labelX)
        .attr("y", labelY)
        .attr("text-anchor", anchor)
        .text(d.country);

      group
        .append("path")
        .attr("class", "annotation-line")
        .attr(
          "d",
          `M${connectorStartX},${labelY - 4} L${connectorEndX},${barY}`,
        );
    });
  }

  annotateGroup({
    title: "Most stable",
    rows: mostStable,
    xText: width < 640 ? innerWidth * 0.38 : innerWidth * 0.36,
    yText: innerHeight * 0.12,
    side: "left",
  });

  annotateGroup({
    title: "Most variable",
    rows: mostVariable,
    xText: width < 640 ? innerWidth * 0.62 : innerWidth * 0.64,
    yText: innerHeight * 0.72,
    side: "right",
  });

  plot
    .append("rect")
    .attr("class", "hit-area")
    .attr("width", innerWidth)
    .attr("height", innerHeight)
    .attr("fill", "transparent")
    .on("pointerenter pointermove", (event) => {
      const [mx, my] = d3.pointer(event);
      const d = hoverData[delaunay.find(mx, my)];
      showTooltip(
        event,
        d,
        d.cx,
        d.cy,
        4.5,
        `<strong>${d.country}</strong><span>Change amount: ${d.changeAmount.toFixed(
          3,
        )}</span><br><span>Typical happiness score: ${d.score.toFixed(
          3,
        )}</span>`,
      );
    })
    .on("pointerleave", hideTooltip);
}

function drawBubbleChart({
  container,
  xKey,
  xLabel,
  titleLines,
  tooltipLabel,
}) {
  const { width, height, margin } = dimensions(container);
  margin.top = width < 640 ? 88 : 78;
  margin.right = width < 640 ? 126 : 138;
  margin.bottom = width < 640 ? 66 : 70;
  margin.left = width < 640 ? 48 : 62;

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const plot = setupSvg(container, margin, width, height);

  const x = d3
    .scaleLinear()
    .domain(d3.extent(countryStats, (d) => d[xKey]))
    .nice()
    .range([0, innerWidth]);
  const y = d3
    .scaleLinear()
    .domain([3, 9])
    .range([innerHeight, 0]);
  const radius = d3
    .scaleLinear()
    .domain(stabilityExtent)
    .range([4, width < 640 ? 21 : 26]);

  const title = plot
    .append("text")
    .attr("class", "chart-title")
    .attr("x", 0)
    .attr("y", -52);
  titleLines.forEach((line, index) => {
    title
      .append("tspan")
      .attr("x", 0)
      .attr("dy", index === 0 ? 0 : "1.2em")
      .text(line);
  });

  plot
    .append("g")
    .attr("class", "grid")
    .call(
      d3
        .axisLeft(y)
        .tickValues([3, 4, 5, 6, 7, 8, 9])
        .tickSize(-innerWidth)
        .tickFormat(""),
    )
    .call((g) => g.select(".domain").remove());

  plot
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(width < 640 ? 4 : 6).tickSizeOuter(0));

  plot
    .append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).tickValues([3, 4, 5, 6, 7, 8, 9]).tickSizeOuter(0));

  plot
    .append("g")
    .selectAll("circle")
    .data(countryStats)
    .join("circle")
    .attr("class", "bubble")
    .attr("cx", (d) => x(d[xKey]))
    .attr("cy", (d) => y(d.score))
    .attr("r", (d) => radius(d.stabilityValue));

  plot
    .append("g")
    .selectAll("text")
    .data(countryStats.filter((d) => labeledCountries.has(d.country)))
    .join("text")
    .attr("class", "bubble-label")
    .attr("x", (d) => {
      const offset = labelOffsets[d.country];
      const direction = offset.anchor === "end" ? -1 : 1;
      return x(d[xKey]) + direction * radius(d.stabilityValue) + offset.x;
    })
    .attr("y", (d) => y(d.score) + labelOffsets[d.country].y)
    .attr("dy", "0.35em")
    .attr("text-anchor", (d) => labelOffsets[d.country].anchor)
    .text((d) => d.country);

  plot.append("circle").attr("class", "hover-point").attr("r", 0);

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 52)
    .attr("text-anchor", "middle")
    .text(xLabel);

  plot
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", width < 640 ? -36 : -44)
    .attr("text-anchor", "middle")
    .text("Happiness score");

  const legend = plot
    .append("g")
    .attr("class", "legend")
    .attr("transform", "translate(12,12)");
  legend
    .append("text")
    .attr("x", 0)
    .attr("y", 0)
    .attr("dy", "0.85em")
    .attr("font-weight", 650)
    .text("Bubble size = stability (more stable = larger)");
  legend.append("circle").attr("cx", 10).attr("cy", 34).attr("r", 5);
  legend.append("circle").attr("cx", 150).attr("cy", 34).attr("r", 18);
  legend.append("text").attr("x", 22).attr("y", 38).text("more variation");
  legend.append("text").attr("x", 174).attr("y", 38).text("more stable");

  const hoverData = countryStats.map((d) => ({
    ...d,
    cx: x(d[xKey]),
    cy: y(d.score),
  }));
  const delaunay = d3.Delaunay.from(
    hoverData,
    (d) => d.cx,
    (d) => d.cy,
  );

  plot
    .append("rect")
    .attr("class", "hit-area")
    .attr("width", innerWidth)
    .attr("height", innerHeight)
    .attr("fill", "transparent")
    .on("pointerenter pointermove", (event) => {
      const [mx, my] = d3.pointer(event);
      const d = hoverData[delaunay.find(mx, my)];
      showTooltip(
        event,
        d,
        d.cx,
        d.cy,
        Math.max(radius(d.stabilityValue), 5),
        `<strong>${d.country}</strong><span>${tooltipLabel}: ${d[xKey].toFixed(
          3,
        )}</span><br><span>Happiness Score: ${d.score.toFixed(
          3,
        )}</span><br><span>Stability: ${d.stability}/100</span>`,
      );
    })
    .on("pointerleave", hideTooltip);
}

function draw() {
  drawDistribution();
  drawVariationBars();
  drawBubbleChart({
    container: bubbleChart,
    xKey: "gdp",
    xLabel: "GDP per capita",
    titleLines: ["Influence of GDP on", "Happiness Index Stability"],
    tooltipLabel: "GDP",
  });
  drawBubbleChart({
    container: socialBubbleChart,
    xKey: "social",
    xLabel: "Social support",
    titleLines: ["Influence of Social Support on", "Happiness Index Stability"],
    tooltipLabel: "Social Support",
  });
}

draw();
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(draw, 150);
});
window.addEventListener("scroll", () => {
  tooltip.classed("is-visible", false);
  d3.selectAll(".hover-point").attr("r", 0);
});
