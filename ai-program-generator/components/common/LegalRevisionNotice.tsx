import Link from 'next/link';

const documents = {
  privacy: {
    title: '개인정보처리방침',
    summary: '설문 결과 활용 동의와 응답 보관 기간, 법정대리인 동의 확인, AI로 전달되는 정보와 국외 처리, 작품 공유 및 탈퇴 후 남는 자료를 안내합니다.',
  },
  terms: {
    title: '이용약관',
    summary: '학교와 교사·강사의 수업 운영 책임, 선택 설문과 학급 밖 공유, AI로 만든 작품의 권리와 참고 예시 이용, 탈퇴와 손해배상 조항을 정리했습니다.',
  },
};

export default function LegalRevisionNotice({ kind, proposed = false }: {
  kind: keyof typeof documents;
  proposed?: boolean;
}) {
  const { title, summary } = documents[kind];
  return (
    <aside aria-label="개정안 안내" className="mb-8 rounded-[var(--r-md)] border-2 border-line bg-surface-2 p-5 text-[17px]">
      <strong>2026년 12월 11일 개정안 공개 · 시행일 미정</strong>
      <p className="mt-2">{proposed ? '아래 내용은 아직 시행되지 않은 개정안입니다.' : '아래 본문은 현재 적용되는 내용입니다.'} 시행일은 별도로 공지합니다.</p>
      <p><strong>주요 변경 사항</strong>　{summary}</p>
      <Link className="inline-flex min-h-11 items-center" href={proposed ? `/${kind}` : `/${kind}/proposed`}>
        {proposed ? `현행 ${title} 보기` : `${title} 개정안 전문 보기`}
      </Link>
    </aside>
  );
}
