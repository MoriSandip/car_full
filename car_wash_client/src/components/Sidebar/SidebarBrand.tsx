import { Link } from "react-router-dom";

type SidebarBrandProps = {
  to: string;
  compact?: boolean;
};

const SidebarBrand = ({ to, compact = false }: SidebarBrandProps) => (
  <Link
    to={to}
    aria-label="Cromi - Your Car, Our Service"
    className="flex min-w-0 items-center gap-2 font-bold text-slate-900"
  >
    <img
      src="/web_logo.png"
      alt=""
      className="h-9 w-9 shrink-0 object-contain"
    />
    <span className={compact ? "hidden min-w-0 lg:block" : "min-w-0"}>
      <span className="block truncate text-base leading-tight">Cromi</span>
      <span className="block truncate text-[10px] font-medium leading-tight text-emerald-700">
        Your Car, Our Service
      </span>
    </span>
  </Link>
);

export default SidebarBrand;
