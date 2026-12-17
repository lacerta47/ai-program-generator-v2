import Button from '@/components/ui/Button';
import type { PreviewProblem } from '@/lib/preview/probe';

export function previewRepairText(problem: PreviewProblem) {
  return problem === 'blank'
    ? { notice: '화면이 비어 있는 것 같아요.', actual: '화면에 아무것도 안 보여요.' }
    : { notice: '프로그램을 실행하다가 문제가 생긴 것 같아요.', actual: '프로그램을 실행할 때 문제가 생겨요.' };
}

export default function PreviewRepairNotice({ problem, onHelp }: {
  problem: PreviewProblem;
  onHelp: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[var(--r-md)] border-2 border-line bg-surface-2 p-3">
      <p role="status" className="text-[17px] text-ink">{previewRepairText(problem).notice}</p>
      <Button variant="ghost" size="md" onClick={onHelp}>같이 고쳐 볼까요?</Button>
    </div>
  );
}
