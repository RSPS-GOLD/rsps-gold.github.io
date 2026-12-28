(function () {
  var tables = Array.from(document.querySelectorAll("main [tabindex='0'] > table"), function (table) {
    return { table: table, wrap: table.parentElement, label: table.querySelector("thead th:first-child") };
  });
  if (!tables.length) return;

  function measure() {
    // Read every table before changing the layout of any wrapper.
    tables.forEach(function (item) {
      var width = item.wrap.clientWidth;
      item.scroll = width > 0 && item.table.offsetWidth > width;
      var labelWidth = item.scroll && item.label ? item.label.offsetWidth : 0;
      item.pinnedWidth = labelWidth <= width * 0.42 ? labelWidth : 0;
    });
    tables.forEach(function (item) {
      item.wrap.toggleAttribute("data-guide-scroll", item.scroll);
      item.wrap.toggleAttribute("data-guide-pinned", !!item.pinnedWidth);
      if (item.pinnedWidth) item.wrap.style.setProperty("--guide-label", item.pinnedWidth + "px");
    });
  }

  // ResizeObserver delivers initial sizes before paint and tracks changes to
  // the available width even when the table itself has a fixed minimum width.
  var observer = window.ResizeObserver && new ResizeObserver(measure);
  tables.forEach(function (item) {
    item.wrap.setAttribute("role", "region");
    if (!observer) return;
    observer.observe(item.wrap);
    observer.observe(item.table);
    if (item.label) observer.observe(item.label);
  });
  if (!observer) {
    measure();
    window.addEventListener("resize", measure);
  }
})();
