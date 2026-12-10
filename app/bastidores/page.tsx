import type { Metadata } from "next";
import { BastidoresCenter } from "@/components/bastidores/bastidores-center";

export const metadata: Metadata = { title: "Bastidores" };

export default function BastidoresPage() {
  return <BastidoresCenter />;
}
