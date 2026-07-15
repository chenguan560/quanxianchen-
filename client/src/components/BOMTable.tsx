import type { BOM } from '../types';
import BOMPanel from './BOMPanel';

interface BOMTableProps {
  bom: BOM;
}

export default function BOMTable({ bom }: BOMTableProps) {
  return <BOMPanel bom={bom} />;
}
