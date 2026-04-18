export const mujiLightTheme = {
  color: ['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A'],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: 'Inter, -apple-system, sans-serif' },
  title: { textStyle: { color: '#3D3531', fontWeight: 300 } },
  legend: { textStyle: { color: '#6B625A' } },
  tooltip: {
    backgroundColor: '#3D3531',
    borderWidth: 0,
    textStyle: { color: '#FAF8F5', fontSize: 11 },
    extraCssText: 'border-radius: 6px; padding: 6px 10px;',
  },
  xAxis: {
    axisLine: { lineStyle: { color: '#EDE8E3' } },
    axisLabel: { color: '#A09890', fontSize: 10 },
    splitLine: { lineStyle: { color: '#F5F2EF' } },
  },
  yAxis: {
    axisLine: { show: false },
    axisLabel: { color: '#A09890', fontSize: 10 },
    splitLine: { lineStyle: { color: '#F5F2EF' } },
  },
}

export const mujiDarkTheme = {
  color: ['#8BAF86', '#C4A55A', '#8A7F76', '#C4786A'],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: 'Inter, -apple-system, sans-serif' },
  title: { textStyle: { color: '#E8E2DA', fontWeight: 300 } },
  legend: { textStyle: { color: '#A09890' } },
  tooltip: {
    backgroundColor: '#3D3531',
    borderWidth: 0,
    textStyle: { color: '#FAF8F5', fontSize: 11 },
    extraCssText: 'border-radius: 6px; padding: 6px 10px;',
  },
  xAxis: {
    axisLine: { lineStyle: { color: '#2E2A25' } },
    axisLabel: { color: '#6B625A', fontSize: 10 },
    splitLine: { lineStyle: { color: '#2E2A25' } },
  },
  yAxis: {
    axisLine: { show: false },
    axisLabel: { color: '#6B625A', fontSize: 10 },
    splitLine: { lineStyle: { color: '#2E2A25' } },
  },
}
