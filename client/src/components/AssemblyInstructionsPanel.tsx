import type { Instructions } from '../types';
import InstructionsPanel from './InstructionsPanel';

interface AssemblyInstructionsPanelProps {
  instructions: Instructions;
}

export default function AssemblyInstructionsPanel({ instructions }: AssemblyInstructionsPanelProps) {
  return <InstructionsPanel instructions={instructions} />;
}
