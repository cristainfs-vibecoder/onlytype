// A new list is only a form draft. The document allocates its native ID on Apply.
export function defaultListLevels(kind = 'numbered') {
  return Array.from({ length: 9 }, (_, index) => ({
    listFormat: kind === 'bullet' ? 'bullet' : 'decimal',
    listText: kind === 'bullet' ? '•' : (kind === 'hierarchy' ? Array.from({ length: index + 1 }, (_, n) => '%' + (n + 1)).join('.') : '%' + (index + 1)) + '.',
    listStart: 1, listLeft: (index + 1) * 18, listHanging: 18,
    restart: index ? 'parent' : 'never', separator: 'tab', alignment: 'left',
    markerFont: 'inherit', markerSize: null, markerBold: null, markerItalic: null, markerColor: null, formatEditable: true
  }));
}

export function availableListLevel(list, styleName) {
  return Array.from({ length: 9 }, (_, index) => index).find(index => !list.bindings?.some(binding => binding.level === index && binding.name !== styleName)) ?? -1;
}
