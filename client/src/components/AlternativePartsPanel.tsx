import type { Part } from '../types';
import PartPanel from './PartPanel';

interface AlternativePartsPanelProps {
  part: Part;
  bomItems: { id: string; name: string }[];
}

export default function AlternativePartsPanel({ part, bomItems }: AlternativePartsPanelProps) {
  return <PartPanel part={part} bomItems={bomItems} />;
}
