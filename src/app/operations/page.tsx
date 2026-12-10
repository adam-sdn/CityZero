import type { Metadata } from "next";
import { CommandCentre } from "../../components/command-centre";

export const metadata: Metadata = { title: "CITYZERO — Emergency operations" };

export default function OperationsPage() {
  return <CommandCentre />;
}
