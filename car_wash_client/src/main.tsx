import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { RouterProvider } from "react-router-dom";
import routes from "./routes/Routes";
import { Provider } from "react-redux";
import { store } from "./redux/store";
import { Toaster } from "sonner";
import ApiRequestUi from "./components/layout/ApiRequestUi";
import FormValidationMonitor from "./components/form/FormValidationMonitor";
import { AppErrorBoundary } from "./components/layout/AppErrorBoundary";

function MobileTableCards() {
  useEffect(() => {
    const root = document.getElementById("root");
    if (!root) return;

    const updateTable = (table: HTMLTableElement) => {
      table.classList.add("mobile-card-table");

      const headerRow = table.tHead?.rows[table.tHead.rows.length - 1];
      const labels = headerRow
        ? Array.from(headerRow.cells).flatMap((cell) =>
            Array.from({ length: cell.colSpan || 1 }, () =>
              cell.textContent?.replace(/\s+/g, " ").trim() ?? ""
            )
          )
        : [];

      Array.from(table.tBodies).forEach((body) => {
        Array.from(body.rows).forEach((row) => {
          let columnIndex = 0;
          Array.from(row.cells).forEach((cell) => {
            const columnSpan = cell.colSpan || 1;
            const label = columnSpan === 1 ? labels[columnIndex] : "";
            if (label) {
              cell.dataset.label = label;
            } else {
              delete cell.dataset.label;
            }
            columnIndex += columnSpan;
          });
        });
      });
    };

    const collectTables = (node: Node, tables: Set<HTMLTableElement>) => {
      const element = node instanceof Element ? node : node.parentElement;
      if (!element) return;

      const containingTable =
        element instanceof HTMLTableElement
          ? element
          : element.closest("table");
      if (containingTable) tables.add(containingTable);
      element
        .querySelectorAll<HTMLTableElement>("table")
        .forEach((table) => tables.add(table));
    };

    root.querySelectorAll<HTMLTableElement>("table").forEach(updateTable);

    const observer = new MutationObserver((mutations) => {
      const tables = new Set<HTMLTableElement>();
      mutations.forEach((mutation) => {
        collectTables(mutation.target, tables);
        mutation.addedNodes.forEach((node) => collectTables(node, tables));
      });
      tables.forEach(updateTable);
    });

    observer.observe(root, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);

  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <Provider store={store}>
        <MobileTableCards />
        <RouterProvider router={routes} />
        <ApiRequestUi />
        <FormValidationMonitor />
        <Toaster />
      </Provider>
    </AppErrorBoundary>
  </StrictMode>
);
