import { dashboard } from "../lib/analytics";
import Overview from "./overview";

export default function Page() {
  return <Overview initial={dashboard()} />;
}
