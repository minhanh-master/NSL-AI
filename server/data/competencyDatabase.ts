import type {
  AiCompetencyCode,
  AiStrand,
  ComponentMatrixEntry,
  DomainOverview,
  GradeLevel,
  NlsIndicator,
  NlsLevel,
  RelationStrength,
  SubjectOption,
  VerificationStatus,
} from '../../shared/types.ts';

export const DATABASE_VERSION = '2026.1-THCS-3456-AI';
export const SOURCE_DOCUMENT_NAME = 'BANG_TICH_HOP_NLS_AI_THCS (Công văn 3456/BGDĐT-GDPT & Khung AI phổ thông)';

export const SUBJECT_OPTIONS: SubjectOption[] = [
  {
    id: 'toan',
    label: 'Toán',
    integrationStrategy:
      'Sử dụng công cụ số (GeoGebra, bảng tính, máy tính cầm tay/phần mềm vẽ đồ thị) để trực quan hóa hình học, xây dựng biểu đồ, phân tích dữ liệu, đối chiếu và kiểm chứng lời giải do AI đề xuất.',
  },
  {
    id: 'ngu_van',
    label: 'Ngữ văn',
    integrationStrategy:
      'Khai thác học liệu số, đánh giá độ tin cậy nguồn thông tin, phân tích văn bản, phát hiện thông tin sai lệch hoặc thiên lệch trong văn bản do AI tạo, và nhận diện vấn đề bản quyền, trích dẫn nguồn.',
  },
  {
    id: 'tieng_anh',
    label: 'Tiếng Anh',
    integrationStrategy:
      'Sử dụng công nghệ hỗ trợ phát âm, luyện nghe, giao tiếp, tra cứu từ vựng/ngữ pháp, nhận phản hồi và kiểm chứng độ chính xác, ngữ cảnh văn hóa của nội dung tiếng Anh do AI tạo ra.',
  },
  {
    id: 'ngoai_ngu_khac',
    label: 'Ngoại ngữ khác',
    integrationStrategy:
      'Khai thác từ điển số, công cụ luyện nghe/phát âm, đối chiếu và kiểm chứng bản dịch hoặc mẫu hội thoại do AI gợi ý với sách giáo khoa và chuẩn ngữ pháp.',
  },
  {
    id: 'gdcd',
    label: 'Giáo dục công dân',
    integrationStrategy:
      'Chú trọng đạo đức số, bảo vệ quyền riêng tư và dữ liệu cá nhân, trách nhiệm công dân trong kỷ nguyên số và AI, ứng xử văn minh trên mạng và nhận diện rủi ro lừa đảo/thao túng.',
  },
  {
    id: 'khtn',
    label: 'Khoa học tự nhiên',
    subSubjects: [
      { id: 'vat_li', label: 'Vật lí' },
      { id: 'hoa_hoc', label: 'Hóa học' },
      { id: 'sinh_hoc', label: 'Sinh học' },
      { id: 'tich_hop_lien_mon', label: 'Nội dung tích hợp liên môn' },
    ],
    integrationStrategy:
      'Khai thác mô phỏng thí nghiệm ảo (PhET/tương đương), xử lý và vẽ đồ thị dữ liệu thực nghiệm, tìm kiếm kiến thức khoa học và kiểm chứng giả thuyết/kết quả do AI đưa ra bằng cơ sở khoa học và thực nghiệm.',
  },
  {
    id: 'lich_su_dia_li',
    label: 'Lịch sử và Địa lí',
    subSubjects: [
      { id: 'lich_su', label: 'Phân môn Lịch sử' },
      { id: 'dia_li', label: 'Phân môn Địa lí' },
      { id: 'lich_su_dia_li_tich_hop', label: 'Nội dung tích hợp Lịch sử - Địa lí' },
    ],
    integrationStrategy:
      'Khai thác bản đồ số, tư liệu lịch sử số hóa, bảng số liệu địa lí; so sánh, đối chiếu và đánh giá độ tin cậy, tính đa chiều của các nguồn sử liệu/thông tin do công cụ số và AI cung cấp.',
  },
  {
    id: 'tin_hoc',
    label: 'Tin học',
    integrationStrategy:
      'Tập trung vào dữ liệu, thuật toán, lập trình, thiết kế sản phẩm số, an toàn thông tin, hiểu nguyên lý hoạt động và giới hạn của AI, sử dụng AI có trách nhiệm và khai báo nguồn.',
  },
  {
    id: 'cong_nghe',
    label: 'Công nghệ',
    integrationStrategy:
      'Tìm kiếm và đánh giá giải pháp kỹ thuật, sử dụng công cụ thiết kế/mô phỏng kỹ thuật số và cải tiến sản phẩm gắn với an toàn, hiệu quả thực tiễn.',
  },
  {
    id: 'gdtc',
    label: 'Giáo dục thể chất',
    integrationStrategy:
      'Khai thác dữ liệu nhịp tim/vận động hoặc video mẫu do giáo viên trình chiếu để quan sát, phân tích kỹ thuật động tác; đặc biệt bảo đảm an toàn thể chất và quyền riêng tư hình ảnh cá nhân.',
  },
  {
    id: 'am_nhac',
    label: 'Nghệ thuật – Âm nhạc',
    integrationStrategy:
      'Tạo lập, biên tập, nghe phân tích sản phẩm âm thanh/nhạc số; chú trọng bản quyền tác phẩm âm nhạc, khai báo công cụ hỗ trợ và giữ vai trò sáng tạo trung tâm của con người.',
  },
  {
    id: 'mi_thuat',
    label: 'Nghệ thuật – Mĩ thuật',
    integrationStrategy:
      'Phân tích bố cục, màu sắc hoặc phác thảo ý tưởng trên công cụ đồ họa số; nhấn mạnh bản quyền hình ảnh, đạo đức sáng tác, khai báo sử dụng AI và giá trị sáng tạo của học sinh.',
  },
  {
    id: 'hdtn_hn',
    label: 'Hoạt động trải nghiệm, hướng nghiệp',
    integrationStrategy:
      'Hợp tác nhóm trên môi trường số, tìm kiếm và kiểm chứng thông tin nghề nghiệp, quản lý kế hoạch dự án cộng đồng và sử dụng công cụ số/AI để đề xuất giải pháp thực tiễn.',
  },
  {
    id: 'gddp',
    label: 'Nội dung giáo dục của địa phương',
    integrationStrategy:
      'Khai thác, kiểm chứng và giới thiệu thông tin, dữ liệu, hình ảnh về văn hóa, lịch sử, kinh tế, môi trường của địa phương; tôn trọng bản quyền tư liệu địa phương.',
  },
];

export const GRADE_DIFFERENTIATION: Record<
  GradeLevel,
  {
    nlsLevel: NlsLevel;
    focusPoints: string[];
  }
> = {
  6: {
    nlsLevel: 'TC1',
    focusPoints: [
      'Nhận diện công nghệ số và AI trong cuộc sống.',
      'Tìm kiếm thông tin theo hướng dẫn rõ ràng.',
      'Sử dụng công cụ số và AI ở mức độ đơn giản.',
      'Bước đầu kiểm chứng thông tin với sách giáo khoa hoặc nguồn tin cậy.',
      'Nhận biết nguy cơ mất an toàn thông tin cá nhân.',
    ],
  },
  7: {
    nlsLevel: 'TC1',
    focusPoints: [
      'Thực hiện nhiệm vụ số theo quy trình rõ ràng.',
      'So sánh, lựa chọn và đánh giá thông tin.',
      'Hợp tác và tạo sản phẩm số đơn giản.',
      'Sử dụng AI có trách nhiệm và khai báo sử dụng.',
      'Nhận biết sai sót và giới hạn của AI.',
    ],
  },
  8: {
    nlsLevel: 'TC2',
    focusPoints: [
      'Tổ chức và phân tích dữ liệu có cấu trúc.',
      'Lựa chọn công cụ số hoặc AI phù hợp với nhiệm vụ.',
      'Đánh giá, chỉnh sửa và hoàn thiện sản phẩm số.',
      'Giải quyết vấn đề thực tiễn bằng công nghệ.',
      'Nhận diện rủi ro, thiên lệch và các vấn đề đạo đức khi sử dụng AI.',
    ],
  },
  9: {
    nlsLevel: 'TC2',
    focusPoints: [
      'Tăng cường khả năng tự chủ trong môi trường số.',
      'Phân tích và đánh giá hiệu quả của giải pháp công nghệ.',
      'Kiểm chứng thông tin từ nhiều nguồn độc lập.',
      'Cải tiến sản phẩm hoặc giải pháp có ứng dụng AI.',
      'Chú trọng trách nhiệm, bản quyền, đạo đức và tư duy phản biện.',
    ],
  },
};

export const DOMAIN_OVERVIEWS: DomainOverview[] = [
  {
    domainId: 1,
    domainName: 'Khai thác dữ liệu và thông tin',
    aiStrands: 'A, B, C (đặc biệt A1/A3, B2, C4)',
    relationLabel: 'Trực tiếp / Bổ trợ',
    focusSummary: 'Tìm kiếm – kiểm chứng – đánh giá – quản trị dữ liệu, thông tin do AI hỗ trợ/tạo ra.',
    integrationCaution: 'Không đồng nhất “AI trả lời” với “nguồn tin cậy”; luôn có bước kiểm chứng.',
  },
  {
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    aiStrands: 'A3, B2/B3, D2',
    relationLabel: 'Trực tiếp',
    focusSummary: 'Tương tác người–AI; chia sẻ, khai báo, trách nhiệm công dân; hợp tác dự án.',
    integrationCaution: 'Ghi rõ vai trò con người và trách nhiệm đối với sản phẩm có AI.',
  },
  {
    domainId: 3,
    domainName: 'Sáng tạo nội dung số',
    aiStrands: 'B, C2, D1/D2',
    relationLabel: 'Trực tiếp',
    focusSummary: 'Tạo/chỉnh sửa sản phẩm số có AI; bản quyền; cải tiến sản phẩm.',
    integrationCaution: 'AI hỗ trợ sáng tạo nhưng không thay thế trách nhiệm tác giả; khai báo sử dụng AI.',
  },
  {
    domainId: 4,
    domainName: 'An toàn',
    aiStrands: 'A2/A3, B1/B2, C4',
    relationLabel: 'Trực tiếp / Bổ trợ',
    focusSummary: 'Quyền riêng tư, dữ liệu cá nhân, rủi ro, giả mạo, thao túng.',
    integrationCaution: 'Một số nội dung NLS như bảo vệ thiết bị, sức khỏe số, môi trường chỉ có liên hệ AI gián tiếp/bổ trợ.',
  },
  {
    domainId: 5,
    domainName: 'Giải quyết vấn đề',
    aiStrands: 'A1/A2, C, D1/D2',
    relationLabel: 'Trực tiếp',
    focusSummary: 'Xác định nhu cầu, lựa chọn AI, thiết kế – thử nghiệm – đánh giá – cải tiến giải pháp.',
    integrationCaution: 'Ưu tiên vấn đề thực tiễn và minh chứng quá trình, không chỉ sản phẩm cuối.',
  },
  {
    domainId: 6,
    domainName: 'Ứng dụng trí tuệ nhân tạo',
    aiStrands: 'A, B, C, D',
    relationLabel: 'Trực tiếp rất cao',
    focusSummary: 'Hiểu – sử dụng – đánh giá AI, gắn với đạo đức, con người và thiết kế hệ thống.',
    integrationCaution: 'Không coi năng lực AI chỉ là viết prompt, thao tác công cụ hoặc lập trình.',
  },
];

interface RawComponentSeed {
  componentId: string;
  componentName: string;
  domainId: number;
  domainName: string;
  relationStrength: RelationStrength;
  aiStrandsSummary: string;
  aiFocus: string;
  sourceRef: string;
  tc1: Array<{ code: string; description: string; verificationStatus?: VerificationStatus; reviewNote?: string }>;
  tc2: Array<{ code: string; description: string; verificationStatus?: VerificationStatus; reviewNote?: string }>;
  ai: Record<GradeLevel, { core: string[]; extended: string[] }>;
}

const RAW_COMPONENTS: RawComponentSeed[] = [
  // Miền 1
  {
    componentId: '1.1',
    componentName: 'Duyệt, tìm kiếm và lọc dữ liệu, thông tin và nội dung số',
    domainId: 1,
    domainName: 'Khai thác dữ liệu và thông tin',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'A1/A3 + C2',
    aiFocus: 'Nhu cầu thông tin, dùng AI hỗ trợ học tập và kiểm chứng kết quả.',
    sourceRef: 'Trang 1–2, Mục II.1.1',
    tc1: [
      { code: '1.1.TC1a', description: 'Giải thích được nhu cầu thông tin.' },
      { code: '1.1.TC1b', description: 'Thực hiện được rõ ràng và theo quy trình các tìm kiếm để tìm dữ liệu, thông tin và nội dung trong môi trường số.' },
      { code: '1.1.TC1c', description: 'Giải thích được cách truy cập và điều hướng các kết quả tìm kiếm.' },
      { code: '1.1.TC1d', description: 'Giải thích được rõ ràng và theo quy trình chiến lược tìm kiếm.' },
    ],
    tc2: [
      { code: '1.1.TC2a', description: 'Minh họa được nhu cầu thông tin.' },
      { code: '1.1.TC2b', description: 'Tổ chức được tìm kiếm dữ liệu, thông tin và nội dung trong môi trường số.' },
      { code: '1.1.TC2c', description: 'Mô tả được cách truy cập những dữ liệu, thông tin và nội dung này cũng như điều hướng giữa chúng.' },
      { code: '1.1.TC2d', description: 'Tổ chức được các chiến lược tìm kiếm.' },
    ],
    ai: {
      6: { core: ['6.A1.3', '6.A3.2', '6.C2.2'], extended: [] },
      7: { core: ['7.A1.2'], extended: ['7.A1.MR1'] },
      8: { core: ['8.A1.2'], extended: [] },
      9: { core: ['9.A3.2', '9.B2.3'], extended: [] },
    },
  },
  {
    componentId: '1.2',
    componentName: 'Đánh giá dữ liệu, thông tin và nội dung số',
    domainId: 1,
    domainName: 'Khai thác dữ liệu và thông tin',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A1 + B1/B2 + C4',
    aiFocus: 'Đánh giá độ tin cậy, rủi ro, thiên lệch và chất lượng thông tin/dữ liệu.',
    sourceRef: 'Trang 2, Mục II.1.2',
    tc1: [
      { code: '1.2.TC1a', description: 'Thực hiện phân tích, so sánh, đánh giá được độ tin cậy và độ chính xác của các nguồn dữ liệu, thông tin và nội dung số đã được tổ chức rõ ràng.' },
      { code: '1.2.TC1b', description: 'Thực hiện phân tích, diễn giải và đánh giá được dữ liệu, thông tin và nội dung số được xác định rõ ràng.' },
    ],
    tc2: [
      { code: '1.2.TC2a', description: 'Thực hiện phân tích, so sánh và đánh giá được các nguồn dữ liệu, thông tin và nội dung số.' },
      { code: '1.2.TC2b', description: 'Thực hiện phân tích, diễn giải và đánh giá được dữ liệu, thông tin và nội dung số.' },
    ],
    ai: {
      6: { core: ['6.A1.3', '6.B1.1', '6.B2.1'], extended: [] },
      7: { core: ['7.A1.2', '7.B2.1', '7.C4.1'], extended: ['7.A1.MR1', '7.C4.MR1'] },
      8: { core: ['8.A1.2', '8.B1.1'], extended: [] },
      9: { core: ['9.A2.2', '9.B2.3', '9.C4.1'], extended: ['9.C4.MR1'] },
    },
  },
  {
    componentId: '1.3',
    componentName: 'Quản lý dữ liệu, thông tin và nội dung số',
    domainId: 1,
    domainName: 'Khai thác dữ liệu và thông tin',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'C4 + B2/A3',
    aiFocus: 'Quản trị dữ liệu gắn với quyền riêng tư, dữ liệu sạch/công bằng và cải thiện bộ dữ liệu.',
    sourceRef: 'Trang 3, Mục II.1.3',
    tc1: [
      { code: '1.3.TC1a', description: 'Lựa chọn được dữ liệu, thông tin và nội dung để tổ chức, lưu trữ và truy xuất chúng một cách thường xuyên trong môi trường số.' },
      { code: '1.3.TC1b', description: 'Sắp xếp chúng một cách trật tự trong một môi trường có cấu trúc.' },
    ],
    tc2: [
      { code: '1.3.TC2a', description: 'Sắp xếp được thông tin, dữ liệu, nội dung để dễ dàng lưu trữ và truy xuất.' },
      { code: '1.3.TC2b', description: 'Tổ chức được thông tin, dữ liệu và nội dung trong một môi trường có cấu trúc.' },
    ],
    ai: {
      6: { core: ['6.A3.3', '6.A3.4'], extended: [] },
      7: { core: ['7.C4.1'], extended: ['7.C4.MR1'] },
      8: { core: ['8.B2.1'], extended: [] },
      9: { core: ['9.B3.2', '9.C4.1'], extended: ['9.C4.MR1', '9.C4.MR2'] },
    },
  },
  // Miền 2
  {
    componentId: '2.1',
    componentName: 'Tương tác thông qua công nghệ số',
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'C2 + A3 + D2',
    aiFocus: 'Tương tác với trợ lí/chatbot và phân định mức tự chủ giữa người và AI.',
    sourceRef: 'Trang 3, Mục II.2.1',
    tc1: [
      { code: '2.1.TC1a', description: 'Thực hiện được các tương tác được xác định rõ ràng và thường xuyên với các công nghệ số.' },
      { code: '2.1.TC1b', description: 'Lựa chọn được các phương tiện giao tiếp số phù hợp, được xác định rõ ràng cho phù hợp với bối cảnh nhất định.' },
    ],
    tc2: [
      { code: '2.1.TC2a', description: 'Lựa chọn được nhiều công nghệ số để tương tác.' },
      { code: '2.1.TC2b', description: 'Lựa chọn được nhiều phương tiện truyền thông số cho phù hợp với bối cảnh nhất định.' },
    ],
    ai: {
      6: { core: ['6.C2.2'], extended: [] },
      7: { core: ['7.A3.1'], extended: ['7.A3.MR1', '7.A3.MR2'] },
      8: { core: ['8.D2.1'], extended: ['8.D2.MR1'] },
      9: { core: ['9.A3.1'], extended: [] },
    },
  },
  {
    componentId: '2.2',
    componentName: 'Chia sẻ thông tin và nội dung thông qua công nghệ số',
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A3 + B2/B3',
    aiFocus: 'Chia sẻ dữ liệu/nội dung có trách nhiệm, khai báo sử dụng AI, tôn trọng quyền và trách nhiệm.',
    sourceRef: 'Trang 3–4, Mục II.2.2',
    tc1: [
      { code: '2.2.TC1a', description: 'Lựa chọn các công nghệ số phù hợp được xác định rõ để trao đổi dữ liệu, thông tin và nội dung số.' },
      { code: '2.2.TC1b', description: 'Giải thích cách thức hoạt động như một trung gian để chia sẻ thông tin và nội dung thông qua các công nghệ kỹ thuật số được xác định rõ ràng và thường xuyên.' },
      { code: '2.2.TC1c', description: 'Minh họa rõ ràng và thường xuyên các phương pháp tham chiếu và ghi chú nguồn.' },
    ],
    tc2: [
      { code: '2.2.TC2a', description: 'Vận dụng được các công nghệ số phù hợp để chia sẻ dữ liệu, thông tin và nội dung số.' },
      { code: '2.2.TC2b', description: 'Giải thích được cách đóng vai trò trung gian để chia sẻ thông tin và nội dung thông qua công nghệ số.' },
      { code: '2.2.TC2c', description: 'Áp dụng được các phương pháp tham chiếu và ghi chú nguồn.' },
    ],
    ai: {
      6: { core: ['6.A3.3', '6.A3.4'], extended: [] },
      7: { core: ['7.B3.1'], extended: [] },
      8: { core: ['8.A3.3', '8.B2.1'], extended: [] },
      9: { core: ['9.B2.1', '9.B2.2'], extended: [] },
    },
  },
  {
    componentId: '2.3',
    componentName: 'Sử dụng công nghệ số để thực hiện trách nhiệm công dân',
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A3 + B3',
    aiFocus: 'Công dân trong kỉ nguyên AI: quyền tự chủ, trách nhiệm, pháp lý, học tập và nghề nghiệp.',
    sourceRef: 'Trang 4, Mục II.2.3',
    tc1: [
      { code: '2.3.TC1a', description: 'Lựa chọn được các dịch vụ số được xác định rõ ràng và phổ biến để tham gia vào xã hội.' },
      { code: '2.3.TC1b', description: 'Xác định được các công nghệ số rõ ràng và thích hợp để tự mình trang bị và tham gia vào xã hội như một công dân.' },
    ],
    tc2: [
      { code: '2.3.TC2a', description: 'Lựa chọn được các dịch vụ số để tham gia vào xã hội.' },
      { code: '2.3.TC2b', description: 'Thảo luận về các công nghệ số phù hợp để nâng cao năng lực của bản thân và tham gia vào xã hội với tư cách là một công dân.' },
    ],
    ai: {
      6: { core: ['6.A3.1', '6.A3.2', '6.A3.3', '6.A3.4'], extended: [] },
      7: { core: ['7.A3.1', '7.A3.2', '7.B3.1'], extended: ['7.A3.MR1', '7.A3.MR2'] },
      8: { core: ['8.A3.1', '8.A3.2', '8.A3.3', '8.B3.1'], extended: [] },
      9: { core: ['9.A3.1', '9.A3.4', '9.B2.2'], extended: [] },
    },
  },
  {
    componentId: '2.4',
    componentName: 'Hợp tác thông qua công nghệ số',
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'D1/D2 + A3',
    aiFocus: 'Hợp tác nhóm trong dự án AI và phối hợp hiệu quả giữa con người với AI.',
    sourceRef: 'Trang 4–5, Mục II.2.4',
    tc1: [
      { code: '2.4.TC1a', description: 'Lựa chọn được các công cụ và công nghệ số được xác định rõ ràng và thường xuyên cho các quá trình hợp tác.' },
    ],
    tc2: [
      { code: '2.4.TC2a', description: 'Lựa chọn được các công cụ và công nghệ số cho các quá trình hợp tác.' },
    ],
    ai: {
      6: { core: [], extended: [] },
      7: { core: ['7.D1.1', '7.D2.1'], extended: ['7.D2.MR1'] },
      8: { core: [], extended: ['8.D2.MR2'] },
      9: { core: ['9.A3.1', '9.D1.1'], extended: [] },
    },
  },
  {
    componentId: '2.5',
    componentName: 'Quy tắc ứng xử trên mạng',
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'B2/B3 + A3',
    aiFocus: 'Chuẩn mực sử dụng AI, minh bạch, trách nhiệm và ứng phó nội dung/rủi ro không phù hợp.',
    sourceRef: 'Trang 5, Mục II.2.5',
    tc1: [
      { code: '2.5.TC1a', description: 'Làm rõ được các chuẩn mực hành vi thường xuyên và được xác định rõ ràng cũng như bí quyết khi sử dụng công nghệ số và tương tác trong môi trường số.' },
      { code: '2.5.TC1b', description: 'Thể hiện được các chiến lược giao tiếp thường xuyên và xác định rõ ràng phương thức giao tiếp phù hợp trong môi trường số.' },
      { code: '2.5.TC1c', description: 'Mô tả các khía cạnh đa dạng về văn hóa và thế hệ được xác định rõ ràng và thông thường cần xem xét trong môi trường số.' },
    ],
    tc2: [
      { code: '2.5.TC2a', description: 'Thảo luận về các chuẩn mực hành vi và cách sử dụng công nghệ số và tương tác trong môi trường số.' },
      { code: '2.5.TC2b', description: 'Thảo luận các chiến lược giao tiếp phù hợp trong môi trường số.' },
      { code: '2.5.TC2c', description: 'Thảo luận các khía cạnh đa dạng về văn hóa và thế hệ cần xem xét trong môi trường số.' },
    ],
    ai: {
      6: { core: ['6.B2.1'], extended: [] },
      7: { core: ['7.B2.2', '7.B3.1'], extended: [] },
      8: { core: ['8.B3.1'], extended: [] },
      9: { core: ['9.B2.1', '9.B2.2', '9.B2.3'], extended: [] },
    },
  },
  {
    componentId: '2.6',
    componentName: 'Quản lý danh tính số',
    domainId: 2,
    domainName: 'Giao tiếp và Hợp tác',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A2/A3 + B1/B2',
    aiFocus: 'Quyền riêng tư, dữ liệu cá nhân, theo dõi/thao túng và giả mạo danh tính.',
    sourceRef: 'Trang 5–6, Mục II.2.6',
    tc1: [
      { code: '2.6.TC1a', description: 'Phân biệt được một loạt các danh tính số thông thường và được xác định rõ ràng.' },
      { code: '2.6.TC1b', description: 'Giải thích được những cách được xác định rõ ràng và thường xuyên để bảo vệ danh tiếng trực tuyến của bản thân.' },
      { code: '2.6.TC1c', description: 'Mô tả dữ liệu được xác định rõ ràng mà bạn thường xuyên thu được thông qua các công cụ, môi trường hoặc dịch vụ số.' },
    ],
    tc2: [
      { code: '2.6.TC2a', description: 'Hiển thị được nhiều danh tính số cụ thể.' },
      { code: '2.6.TC2b', description: 'Thảo luận những cách cụ thể để bảo vệ danh tiếng trực tuyến của bản thân.' },
      { code: '2.6.TC2c', description: 'Thao tác dữ liệu cá nhân tạo ra thông qua các công cụ, môi trường hoặc dịch vụ số.' },
    ],
    ai: {
      6: { core: ['6.A3.3', '6.A3.4'], extended: [] },
      7: { core: ['7.A3.2'], extended: [] },
      8: { core: ['8.A2.1', '8.A2.2', '8.B1.1'], extended: [] },
      9: { core: ['9.B2.3'], extended: [] },
    },
  },
  // Miền 3
  {
    componentId: '3.1',
    componentName: 'Phát triển nội dung số',
    domainId: 3,
    domainName: 'Sáng tạo nội dung số',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'C2 + D1/D2 + B3',
    aiFocus: 'Tạo sản phẩm số có AI, lựa chọn dùng AI phù hợp và khai báo việc sử dụng AI.',
    sourceRef: 'Trang 6, Mục II.3.1',
    tc1: [
      { code: '3.1.TC1a', description: 'Chỉ ra được cách tạo và chỉnh sửa nội dung có khái niệm cụ thể và mang tính phổ thông bằng những định dạng rõ ràng, phổ biến.' },
      { code: '3.1.TC1b', description: 'Thể hiện được bản thân thông qua việc tạo ra các nội dung số thông thường và được xác định rõ ràng.' },
    ],
    tc2: [
      { code: '3.1.TC2a', description: 'Chỉ ra được cách tạo và chỉnh sửa nội dung ở các định dạng khác nhau.' },
      { code: '3.1.TC2b', description: 'Thể hiện được bản thân thông qua việc tạo ra các nội dung số.' },
    ],
    ai: {
      6: { core: ['6.A3.2', '6.D1.1'], extended: [] },
      7: { core: ['7.D2.1', '7.B3.1'], extended: ['7.D2.MR1'] },
      8: { core: ['8.D2.1'], extended: ['8.D2.MR2'] },
      9: { core: ['9.C2.1', '9.B2.1'], extended: ['9.C2.MR1'] },
    },
  },
  {
    componentId: '3.2',
    componentName: 'Tích hợp và tạo lập lại nội dung số',
    domainId: 3,
    domainName: 'Sáng tạo nội dung số',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'C2 + D2 + A3/B3',
    aiFocus: 'Chỉnh sửa, kết hợp, kiểm chứng và cải tiến nội dung/sản phẩm có AI.',
    sourceRef: 'Trang 6–7, Mục II.3.2',
    tc1: [
      { code: '3.2.TC1a', description: 'Giải thích được các cách sửa đổi, tinh chỉnh, cải thiện và tích hợp các mục nội dung và thông tin mới được xác định rõ ràng để tạo ra những nội dung và thông tin mới và độc đáo.' },
    ],
    tc2: [
      { code: '3.2.TC2a', description: 'Thảo luận các cách sửa đổi, tinh chỉnh, cải thiện và tích hợp nội dung và thông tin mới để tạo ra những nội dung và thông tin mới và độc đáo.' },
    ],
    ai: {
      6: { core: ['6.A1.3'], extended: [] },
      7: { core: ['7.D2.1', '7.B3.1'], extended: ['7.D2.MR1'] },
      8: { core: ['8.A3.3'], extended: [] },
      9: { core: ['9.D2.1', '9.C4.1', '9.B2.1'], extended: ['9.D2.MR1', '9.D2.MR2'] },
    },
  },
  {
    componentId: '3.3',
    componentName: 'Thực thi bản quyền và giấy phép',
    domainId: 3,
    domainName: 'Sáng tạo nội dung số',
    relationStrength: 'bo_tro_truc_tiep',
    aiStrandsSummary: 'B1/B2/B3 + A3',
    aiFocus: 'Bản quyền, quyền dữ liệu, trung thực và khai báo khi dùng AI. L8-9 có YCCD nêu trực tiếp bản quyền.',
    sourceRef: 'Trang 7, Mục II.3.3',
    tc1: [
      { code: '3.3.TC1a', description: 'Chỉ ra được các quy tắc thông thường và được xác định rõ ràng về bản quyền và giấy phép áp dụng cho dữ liệu, thông tin và nội dung số.' },
    ],
    tc2: [
      { code: '3.3.TC2a', description: 'Thảo luận các quy tắc về bản quyền và giấy phép áp dụng cho thông tin và nội dung số.' },
    ],
    ai: {
      6: { core: ['6.A3.3'], extended: [] },
      7: { core: ['7.B3.1', '7.C4.1'], extended: [] },
      8: { core: ['8.B2.1', '8.A3.3'], extended: [] },
      9: { core: ['9.B2.1'], extended: [] },
    },
  },
  {
    componentId: '3.4',
    componentName: 'Lập trình',
    domainId: 3,
    domainName: 'Sáng tạo nội dung số',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'C1/C5 + D1/D2',
    aiFocus: 'Dữ liệu, thuật toán, huấn luyện và xây dựng/kiểm thử sản phẩm AI. Không đồng nhất năng lực AI với lập trình.',
    sourceRef: 'Trang 7, Mục II.3.4',
    tc1: [
      { code: '3.4.TC1a', description: 'Liệt kê được các hướng dẫn thông thường và được xác định rõ ràng cho một hệ thống máy tính để giải quyết các vấn đề thường ngày hoặc thực hiện các tác vụ thường ngày.' },
    ],
    tc2: [
      { code: '3.4.TC2a', description: 'Liệt kê được các hướng dẫn cho một hệ thống máy tính để giải quyết một vấn đề nhất định hoặc thực hiện một nhiệm vụ cụ thể.' },
    ],
    ai: {
      6: { core: ['6.C1.1'], extended: [] },
      7: { core: ['7.C5.1', '7.C5.2', '7.D2.1'], extended: ['7.C5.MR1', '7.D2.MR1'] },
      8: { core: ['8.C1.1', '8.C5.1'], extended: [] },
      9: { core: [], extended: ['9.C2.MR1', '9.D2.MR1', '9.D2.MR2'] },
    },
  },
  // Miền 4
  {
    componentId: '4.1',
    componentName: 'Bảo vệ thiết bị',
    domainId: 4,
    domainName: 'An toàn',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'B2/B1',
    aiFocus: 'An toàn khi sử dụng công cụ AI và nhận diện rủi ro. Khung AI THCS không quy định riêng bảo vệ thiết bị phần cứng.',
    sourceRef: 'Trang 7–8, Mục II.4.1',
    tc1: [
      { code: '4.1.TC1a', description: 'Chỉ ra được những cách thức cơ bản và phổ biến để bảo vệ thiết bị và nội dung số.' },
      { code: '4.1.TC1b', description: 'Phân biệt được những rủi ro và mối đe dọa cơ bản và phổ biến trong môi trường số.' },
      { code: '4.1.TC1c', description: 'Chọn lựa được các biện pháp an toàn và bảo mật rõ ràng và thường xuyên.' },
      { code: '4.1.TC1d', description: 'Chỉ ra được những cách thức cơ bản và phổ biến để quan tâm đến mức độ tin cậy và quyền riêng tư.' },
    ],
    tc2: [
      { code: '4.1.TC2a', description: 'Thiết lập được những cách thức bảo vệ thiết bị và nội dung số.' },
      { code: '4.1.TC2b', description: 'Phân biệt được rủi ro và mối đe dọa trong môi trường số.' },
      { code: '4.1.TC2c', description: 'Chọn lựa được các biện pháp an toàn và bảo mật.' },
      { code: '4.1.TC2d', description: 'Giải thích được các cách thức để quan tâm đến mức độ tin cậy và quyền riêng tư.' },
    ],
    ai: {
      6: { core: ['6.B2.1'], extended: [] },
      7: { core: ['7.B2.1'], extended: [] },
      8: { core: ['8.B1.1', '8.B2.1'], extended: [] },
      9: { core: ['9.B2.3'], extended: [] },
    },
  },
  {
    componentId: '4.2',
    componentName: 'Bảo vệ dữ liệu cá nhân và quyền riêng tư',
    domainId: 4,
    domainName: 'An toàn',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A2/A3 + B1/B2 + C4',
    aiFocus: 'Bảo vệ dữ liệu cá nhân, quyền riêng tư, rủi ro dữ liệu và thu thập dữ liệu công bằng.',
    sourceRef: 'Trang 8, Mục II.4.2',
    tc1: [
      { code: '4.2.TC1a', description: 'Giải thích được các cách thức cơ bản và phổ biến để bảo vệ dữ liệu cá nhân và quyền riêng tư trong môi trường số.' },
      { code: '4.2.TC1b', description: 'Giải thích được các cách thức cơ bản và phổ biến để sử dụng và chia sẻ thông tin định danh cá nhân một cách an toàn.' },
      { code: '4.2.TC1c', description: 'Chỉ ra được các tuyên bố cơ bản và phổ biến trong chính sách quyền riêng tư về cách sử dụng dữ liệu cá nhân trong các dịch vụ số.' },
    ],
    tc2: [
      { code: '4.2.TC2a', description: 'Thảo luận về cách bảo vệ dữ liệu cá nhân và quyền riêng tư trong môi trường số.' },
      { code: '4.2.TC2b', description: 'Thảo luận về cách sử dụng và chia sẻ thông tin định danh cá nhân một cách an toàn.' },
      { code: '4.2.TC2c', description: 'Chỉ ra được các tuyên bố trong chính sách quyền riêng tư về cách sử dụng dữ liệu cá nhân trong các dịch vụ số.' },
    ],
    ai: {
      6: { core: ['6.A3.3', '6.A3.4', '6.B2.1'], extended: [] },
      7: { core: ['7.C4.1'], extended: [] },
      8: { core: ['8.A2.1', '8.A2.2', '8.B1.1', '8.B2.1'], extended: [] },
      9: { core: ['9.B3.2'], extended: [] },
    },
  },
  {
    componentId: '4.3',
    componentName: 'Bảo vệ sức khỏe và an sinh số',
    domainId: 4,
    domainName: 'An toàn',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'A1/A2 + B2',
    aiFocus: 'Tác động của AI, nguy cơ lạm dụng, thao túng và cách sử dụng an toàn. Không có YCCD AI THCS riêng về sức khỏe số.',
    sourceRef: 'Trang 9, Mục II.4.3',
    tc1: [
      { code: '4.3.TC1a', description: 'Giải thích được những cách thức cơ bản và phổ biến để tránh rủi ro và đe dọa đối với sức khỏe thể chất và tinh thần khi sử dụng công nghệ số.' },
      {
        code: '4.3.TC1b',
        description: 'Lựa chọn được những cách thức cơ bản và phổ biến để bảo vệ bản thân khỏi nguy cơ trong môi trường số. Chỉ ra được những công.',
        verificationStatus: 'needs_review',
        reviewNote: 'Cụm cuối câu trong tài liệu nguồn bị ngắt dòng sang 4.3.TC1c ("Chỉ ra được những công. / nghệ số cơ bản..."), cần đối chiếu văn bản gốc Công văn 3456.',
      },
      {
        code: '4.3.TC1c',
        description: 'nghệ số cơ bản và phổ biến giúp tăng cường thịnh vượng xã hội và sự hòa hợp trong xã hội.',
        verificationStatus: 'needs_review',
        reviewNote: 'Đầu câu trong tài liệu nguồn nối từ 4.3.TC1b ("Chỉ ra được những công nghệ số cơ bản..."), cần đối chiếu văn bản gốc Công văn 3456.',
      },
    ],
    tc2: [
      { code: '4.3.TC2a', description: 'Giải thích được những cách thức để tránh những sự đe dọa liên quan đến việc sử dụng công nghệ số đối với sức khỏe thể chất và tinh thần.' },
      { code: '4.3.TC2b', description: 'Lựa chọn được cách thức bảo vệ bản thân và người khác khỏi nguy cơ trong môi trường số.' },
      { code: '4.3.TC2c', description: 'Thảo luận về những công nghệ số giúp tăng cường thịnh vượng xã hội và sự hòa hợp trong xã hội.' },
    ],
    ai: {
      6: { core: ['6.C1.2', '6.D1.1'], extended: [] },
      7: { core: ['7.A2.1'], extended: [] },
      8: { core: ['8.A1.2', '8.A2.2'], extended: [] },
      9: { core: ['9.A1.1'], extended: [] },
    },
  },
  {
    componentId: '4.4',
    componentName: 'Bảo vệ môi trường',
    domainId: 4,
    domainName: 'An toàn',
    relationStrength: 'gian_tiep',
    aiStrandsSummary: 'A2/D1/C2',
    aiFocus: 'Tác động xã hội và giải pháp AI cho vấn đề thực tiễn. Khung AI THCS không có YCCD cốt lõi trực tiếp về tác động môi trường của công nghệ số.',
    sourceRef: 'Trang 9, Mục II.4.4',
    tc1: [
      { code: '4.4.TC1a', description: 'Chỉ ra được những tác động cơ bản và phổ biến của công nghệ số và việc sử dụng công nghệ số đối với môi trường.' },
    ],
    tc2: [
      { code: '4.4.TC2a', description: 'Thảo luận về các cách thức bảo vệ môi trường khỏi tác động của công nghệ số và việc sử dụng công nghệ số.' },
    ],
    ai: {
      6: { core: ['6.C1.2'], extended: [] },
      7: { core: ['7.D1.1'], extended: [] },
      8: { core: [], extended: [] },
      9: { core: ['9.A1.1', '9.A2.1', '9.C2.1'], extended: [] },
    },
  },
  // Miền 5
  {
    componentId: '5.1',
    componentName: 'Giải quyết các vấn đề kỹ thuật',
    domainId: 5,
    domainName: 'Giải quyết vấn đề',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'C2/C3/C5 + D2',
    aiFocus: 'Hiểu công nghệ, thử nghiệm, kiểm tra và cải tiến sản phẩm AI khi có vấn đề.',
    sourceRef: 'Trang 10, Mục II.5.1',
    tc1: [
      { code: '5.1.TC1a', description: 'Chỉ ra được các vấn đề kỹ thuật thông thường và được xác định rõ ràng khi vận hành thiết bị và sử dụng môi trường số.' },
      { code: '5.1.TC1b', description: 'Chọn được các giải pháp được xác định rõ ràng và thông thường cho chúng.' },
    ],
    tc2: [
      { code: '5.1.TC2a', description: 'Phân biệt được các vấn đề kỹ thuật khi vận hành thiết bị và sử dụng môi trường số.' },
      { code: '5.1.TC2b', description: 'Chọn được giải pháp cho chúng.' },
    ],
    ai: {
      6: { core: ['6.C2.2', '6.C3.1'], extended: [] },
      7: { core: ['7.C5.1'], extended: ['7.D2.MR1'] },
      8: { core: [], extended: ['8.D2.MR2'] },
      9: { core: ['9.D2.1'], extended: ['9.D2.MR1', '9.D2.MR2'] },
    },
  },
  {
    componentId: '5.2',
    componentName: 'Xác định nhu cầu và giải pháp công nghệ',
    domainId: 5,
    domainName: 'Giải quyết vấn đề',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A1/A2 + D1',
    aiFocus: 'Xác định nhu cầu/vấn đề, cân nhắc có nên dùng AI và lựa chọn giải pháp phù hợp.',
    sourceRef: 'Trang 10, Mục II.5.2',
    tc1: [
      { code: '5.2.TC1a', description: 'Chỉ ra được những nhu cầu được xác định rõ ràng và thường xuyên.' },
      { code: '5.2.TC1b', description: 'Chọn được các công cụ số thông thường và được xác định rõ ràng cũng như các giải pháp công nghệ có thể có để giải quyết những nhu cầu đó.' },
      { code: '5.2.TC1c', description: 'Chọn được những cách thông thường và được xác định rõ ràng để điều chỉnh và tùy chỉnh môi trường số theo nhu cầu cá nhân.' },
    ],
    tc2: [
      {
        code: '5.2.TC2a',
        description: 'Giải thích nhu cầu cá nhân, và.',
        verificationStatus: 'needs_review',
        reviewNote: 'Mô tả trong tài liệu nguồn kết thúc ở "Giải thích nhu cầu cá nhân, và.", cần đối chiếu văn bản gốc Công văn 3456.',
      },
      { code: '5.2.TC2b', description: 'Lựa chọn được các công cụ số và các giải pháp công nghệ có thể có để giải quyết những nhu cầu đó.' },
      { code: '5.2.TC2c', description: 'Chọn được cách điều chỉnh và tùy chỉnh môi trường số theo nhu cầu cá nhân.' },
    ],
    ai: {
      6: { core: ['6.D1.1'], extended: [] },
      7: { core: ['7.D1.1'], extended: ['7.D1.MR1'] },
      8: { core: ['8.D1.1'], extended: ['8.D1.MR1'] },
      9: { core: ['9.C2.1', '9.D1.1'], extended: [] },
    },
  },
  {
    componentId: '5.3',
    componentName: 'Sử dụng sáng tạo công nghệ số',
    domainId: 5,
    domainName: 'Giải quyết vấn đề',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'C2 + D1/D2 + A3',
    aiFocus: 'Dùng AI sáng tạo để giải quyết vấn đề, tạo sản phẩm và thể hiện bản thân.',
    sourceRef: 'Trang 11, Mục II.5.3',
    tc1: [
      { code: '5.3.TC1a', description: 'Chọn được các công cụ và công nghệ số có thể được sử dụng để tạo ra kiến thức rõ ràng cũng như các quy trình và sản phẩm đổi mới được xác định rõ ràng.' },
      { code: '5.3.TC1b', description: 'Gắn kết được cá nhân và tập thể vào một số quá trình xử lý nhận thức để hiểu và giải quyết các vấn đề mang tính khái niệm và tình huống có vấn đề thông thường và được xác định rõ ràng trong môi trường số.' },
    ],
    tc2: [
      { code: '5.3.TC2a', description: 'Phân biệt được các công cụ và công nghệ số có thể được sử dụng để tạo ra kiến thức và đổi mới quy trình và sản phẩm.' },
      { code: '5.3.TC2b', description: 'Gắn kết được cá nhân và tập thể vào quá trình xử lý nhận thức để hiểu và giải quyết các vấn đề khái niệm và tình huống có vấn đề trong môi trường số.' },
    ],
    ai: {
      6: { core: ['6.A3.2'], extended: [] },
      7: { core: ['7.D1.1', '7.D2.1'], extended: ['7.D2.MR1'] },
      8: { core: ['8.D1.1'], extended: ['8.D2.MR2'] },
      9: { core: ['9.A3.3', '9.C2.1', '9.D2.1'], extended: ['9.C2.MR1', '9.D2.MR2'] },
    },
  },
  {
    componentId: '5.4',
    componentName: 'Xác định các vấn đề cần cải thiện về NLS',
    domainId: 5,
    domainName: 'Giải quyết vấn đề',
    relationStrength: 'bo_tro',
    aiStrandsSummary: 'A3 + C2',
    aiFocus: 'Tự định hướng học tập, phát triển năng lực để làm việc/học tập hiệu quả trong thế giới có AI.',
    sourceRef: 'Trang 11, Mục II.5.4',
    tc1: [
      { code: '5.4.TC1a', description: 'Giải thích được NLS của bản thân cần được cải thiện hoặc cập nhật ở đâu.' },
      { code: '5.4.TC1b', description: 'Chỉ ra được nơi để tìm kiếm các cơ hội được xác định rõ ràng để phát triển bản thân và cập nhật sự phát triển công nghệ số.' },
    ],
    tc2: [
      { code: '5.4.TC2a', description: 'Thảo luận về lĩnh vực NLS của bản thân cần được cải thiện hoặc cập nhật.' },
      { code: '5.4.TC2b', description: 'Chỉ ra được cách hỗ trợ người khác phát triển NLS của họ.' },
      { code: '5.4.TC2c', description: 'Chỉ ra được nơi để tìm kiếm các cơ hội phát triển bản thân và cập nhật sự phát triển công nghệ số.' },
    ],
    ai: {
      6: { core: ['6.A3.2'], extended: [] },
      7: { core: [], extended: [] },
      8: { core: [], extended: [] },
      9: { core: ['9.A3.1', '9.A3.2', '9.A3.4'], extended: [] },
    },
  },
  // Miền 6
  {
    componentId: '6.1',
    componentName: 'Hiểu biết về trí tuệ nhân tạo',
    domainId: 6,
    domainName: 'Ứng dụng trí tuệ nhân tạo',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A1 + C1/C3/C4/C5',
    aiFocus: 'Bản chất AI, dữ liệu, thuật toán, công nghệ và cách AI học/hoạt động.',
    sourceRef: 'Trang 12, Mục II.6.1',
    tc1: [
      { code: '6.1.TC1a', description: 'Giải thích được nguyên tắc hoạt động cơ bản của AI.' },
      { code: '6.1.TC1b', description: 'Diễn giải được các thuật ngữ và khái niệm liên quan đến AI.' },
    ],
    tc2: [
      { code: '6.1.TC2a', description: 'Áp dụng được các nguyên tắc cơ bản của AI để giải quyết vấn đề đơn giản.' },
      { code: '6.1.TC2b', description: 'Thực hiện được các thao tác cơ bản trên các công cụ AI.' },
    ],
    ai: {
      6: { core: ['6.A1.1', '6.A1.2', '6.C1.1', '6.C2.1', '6.C3.1'], extended: ['6.C1.MR1'] },
      7: { core: ['7.C5.1', '7.C5.2'], extended: ['7.C5.MR1'] },
      8: { core: ['8.C1.1', '8.C5.1'], extended: ['8.C1.MR1', '8.C5.MR1'] },
      9: { core: ['9.C4.1', '9.A2.2'], extended: [] },
    },
  },
  {
    componentId: '6.2',
    componentName: 'Sử dụng trí tuệ nhân tạo',
    domainId: 6,
    domainName: 'Ứng dụng trí tuệ nhân tạo',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'C2 + D1/D2 + B2/B3/A3',
    aiFocus: 'Lựa chọn, sử dụng, triển khai AI trong học tập/dự án một cách an toàn và có trách nhiệm.',
    sourceRef: 'Trang 12, Mục II.6.2',
    tc1: [
      { code: '6.2.TC1a', description: 'Sử dụng được các công cụ AI trong công việc và học tập hàng ngày.' },
      { code: '6.2.TC1b', description: 'Thực hành được các kỹ năng sử dụng AI thông qua các bài tập và dự án nhỏ.' },
      { code: '6.2.TC1c', description: 'Xem xét các khía cạnh đạo đức khi sử dụng AI, bảo đảm không vi phạm quyền riêng tư và bảo mật dữ liệu.' },
    ],
    tc2: [
      { code: '6.2.TC2a', description: 'Tối ưu hóa việc sử dụng các công cụ AI để đạt hiệu quả cao hơn.' },
      { code: '6.2.TC2b', description: 'Quản lý được việc triển khai các công cụ AI trong các dự án nhỏ.' },
      { code: '6.2.TC2c', description: 'Bảo vệ được dữ liệu cá nhân và tuân thủ các quy định pháp luật về bảo mật thông tin khi sử dụng AI.' },
    ],
    ai: {
      6: { core: ['6.A3.2', '6.B2.1', '6.D1.1'], extended: [] },
      7: { core: ['7.B3.1', '7.D1.1', '7.D2.1'], extended: ['7.D2.MR1'] },
      8: { core: ['8.B2.1', '8.D1.1', '8.D2.1'], extended: ['8.D2.MR2'] },
      9: { core: ['9.B2.1', '9.C2.1', '9.D1.1'], extended: ['9.C2.MR1'] },
    },
  },
  {
    componentId: '6.3',
    componentName: 'Đánh giá trí tuệ nhân tạo',
    domainId: 6,
    domainName: 'Ứng dụng trí tuệ nhân tạo',
    relationStrength: 'truc_tiep',
    aiStrandsSummary: 'A1/A2/A3 + B1/B2 + C4 + D2',
    aiFocus: 'Kiểm chứng, đánh giá an toàn/độ tin cậy, giới hạn, chất lượng và hiệu quả của AI.',
    sourceRef: 'Trang 12–13, Mục II.6.3',
    tc1: [
      { code: '6.3.TC1a', description: 'Giải thích được cách thức hoạt động của các hệ thống AI đơn giản.' },
      { code: '6.3.TC1b', description: 'Tóm tắt được các đặc điểm và ứng dụng của hệ thống AI.' },
    ],
    tc2: [
      { code: '6.3.TC2a', description: 'Phân tích được hiệu quả của hệ thống AI trong việc giải quyết các vấn đề cụ thể.' },
      { code: '6.3.TC2b', description: 'So sánh được hiệu suất của các hệ thống AI khác nhau.' },
    ],
    ai: {
      6: { core: ['6.A1.3', '6.B1.1', '6.B2.1', '6.D2.1'], extended: [] },
      7: { core: ['7.A1.2', '7.B2.1', '7.C4.1'], extended: ['7.A1.MR1', '7.D1.MR1'] },
      8: { core: ['8.A1.2', '8.A3.3', '8.B1.1'], extended: [] },
      9: { core: ['9.B2.3', '9.C4.1', '9.D2.1'], extended: ['9.D2.MR1', '9.D2.MR2'] },
    },
  },
];

// Build complete ComponentMatrixEntry list, NlsIndicator map, and AiCompetencyCode map
export const COMPONENT_MATRIX: ComponentMatrixEntry[] = RAW_COMPONENTS.map((raw) => ({
  componentId: raw.componentId,
  componentName: raw.componentName,
  domainId: raw.domainId,
  domainName: raw.domainName,
  relationStrength: raw.relationStrength,
  aiStrandsSummary: raw.aiStrandsSummary,
  aiFocus: raw.aiFocus,
  aiCodesByGrade: raw.ai,
  sourceRef: raw.sourceRef,
  tc1Indicators: raw.tc1.map((item) => ({
    code: item.code,
    domainId: raw.domainId,
    domainName: raw.domainName,
    componentId: raw.componentId,
    componentName: raw.componentName,
    level: 'TC1',
    applicableGrades: [6, 7],
    description: item.description,
    verificationStatus: item.verificationStatus ?? 'verified',
    reviewNote: item.reviewNote,
    sourceRef: raw.sourceRef,
  })),
  tc2Indicators: raw.tc2.map((item) => ({
    code: item.code,
    domainId: raw.domainId,
    domainName: raw.domainName,
    componentId: raw.componentId,
    componentName: raw.componentName,
    level: 'TC2',
    applicableGrades: [8, 9],
    description: item.description,
    verificationStatus: item.verificationStatus ?? 'verified',
    reviewNote: item.reviewNote,
    sourceRef: raw.sourceRef,
  })),
}));

export const ALL_NLS_INDICATORS: NlsIndicator[] = COMPONENT_MATRIX.flatMap((c) => [
  ...c.tc1Indicators,
  ...c.tc2Indicators,
]);

export const NLS_INDICATOR_MAP: Map<string, NlsIndicator> = new Map(
  ALL_NLS_INDICATORS.map((ind) => [ind.code, ind]),
);

// Explicit descriptions present in source PDF (page 13 example), all others marked needs_review per §3.4
const EXPLICIT_AI_DESCRIPTIONS_IN_SOURCE: Record<string, string> = {
  '6.A1.3': 'Kiểm tra lại kết quả do AI đưa ra trước khi sử dụng.',
  '6.B2.1': 'Đánh giá độ an toàn/minh bạch của công cụ AI.',
};

const aiCodeMap = new Map<string, AiCompetencyCode>();
for (const comp of COMPONENT_MATRIX) {
  for (const grade of [6, 7, 8, 9] as GradeLevel[]) {
    const group = comp.aiCodesByGrade[grade];
    const registerCode = (code: string, isExtended: boolean) => {
      const existing = aiCodeMap.get(code);
      const parts = code.split('.');
      const subtopic = parts[1] ?? 'A1';
      const strand = (subtopic.charAt(0) as AiStrand) || 'A';
      if (existing) {
        if (!existing.mappedComponents.includes(comp.componentId)) {
          existing.mappedComponents.push(comp.componentId);
        }
        return;
      }
      const explicitDesc = EXPLICIT_AI_DESCRIPTIONS_IN_SOURCE[code] ?? null;
      aiCodeMap.set(code, {
        code,
        grade,
        strand,
        subtopic,
        isExtended,
        mappedComponents: [comp.componentId],
        officialDescription: explicitDesc,
        pedagogicalContext: `${comp.aiFocus} (${comp.aiStrandsSummary})`,
        verificationStatus: explicitDesc ? 'verified' : 'needs_review',
        reviewNote: explicitDesc
          ? undefined
          : 'Mã YCCD AI có trong bảng đối chiếu nguồn; nội dung chi tiết từng chỉ báo thuộc Khung AI phổ thông cần đối chiếu văn bản gốc khi sử dụng.',
        sourceRef: comp.sourceRef,
      });
    };
    for (const code of group.core) registerCode(code, false);
    for (const code of group.extended) registerCode(code, true);
  }
}

export const ALL_AI_CODES: AiCompetencyCode[] = Array.from(aiCodeMap.values()).sort((a, b) =>
  a.code.localeCompare(b.code),
);
export const AI_CODE_MAP: Map<string, AiCompetencyCode> = aiCodeMap;

export function getNlsLevelForGrade(grade: GradeLevel): NlsLevel {
  return grade === 6 || grade === 7 ? 'TC1' : 'TC2';
}

export function findNlsIndicator(code: string): NlsIndicator | undefined {
  return NLS_INDICATOR_MAP.get(code.trim());
}

export function findAiCode(code: string): AiCompetencyCode | undefined {
  return AI_CODE_MAP.get(code.trim());
}

export function isValidNlsCodeForGrade(code: string, grade: GradeLevel): boolean {
  const indicator = findNlsIndicator(code);
  if (!indicator) return false;
  return indicator.level === getNlsLevelForGrade(grade) && indicator.applicableGrades.includes(grade);
}

export function isValidAiCodeForGrade(code: string, grade: GradeLevel): boolean {
  const ai = findAiCode(code);
  if (!ai) return false;
  return ai.grade === grade;
}

export function getComponentByIndicatorCode(nlsCode: string): ComponentMatrixEntry | undefined {
  const ind = findNlsIndicator(nlsCode);
  if (!ind) return undefined;
  return COMPONENT_MATRIX.find((c) => c.componentId === ind.componentId);
}

export function areNlsAndAiCompatible(nlsCode: string, aiCode: string, grade: GradeLevel): boolean {
  if (!isValidNlsCodeForGrade(nlsCode, grade)) return false;
  if (!isValidAiCodeForGrade(aiCode, grade)) return false;
  const comp = getComponentByIndicatorCode(nlsCode);
  if (!comp) return false;
  const gradeGroup = comp.aiCodesByGrade[grade];
  return gradeGroup.core.includes(aiCode) || gradeGroup.extended.includes(aiCode);
}

export function getSubjectOption(subjectId: string): SubjectOption | undefined {
  return SUBJECT_OPTIONS.find((s) => s.id === subjectId);
}

export function getSubjectLabel(subjectId: string, subSubjectId?: string): string {
  const subj = getSubjectOption(subjectId);
  if (!subj) return subjectId;
  if (subSubjectId && subj.subSubjects) {
    const sub = subj.subSubjects.find((ss) => ss.id === subSubjectId);
    if (sub) return `${subj.label} (${sub.label})`;
  }
  return subj.label;
}

export function getDatabasePromptSummary(grade: GradeLevel): string {
  const level = getNlsLevelForGrade(grade);
  const lines: string[] = [];
  for (const comp of COMPONENT_MATRIX) {
    const indicators = level === 'TC1' ? comp.tc1Indicators : comp.tc2Indicators;
    const aiGroup = comp.aiCodesByGrade[grade];
    const indText = indicators.map((i) => `${i.code}: ${i.description}`).join(' | ');
    const aiCoreText = aiGroup.core.length > 0 ? aiGroup.core.join(', ') : 'Không có mã cốt lõi trực tiếp';
    const aiExtText = aiGroup.extended.length > 0 ? ` | MR: ${aiGroup.extended.join(', ')}` : '';
    lines.push(
      `[${comp.componentId} ${comp.componentName} | Liên hệ AI: ${comp.relationStrength} | Mạch: ${comp.aiStrandsSummary}]\n  NLS (${level}): ${indText}\n  AI Lớp ${grade} (ưu tiên cốt lõi): ${aiCoreText}${aiExtText}`,
    );
  }
  return lines.join('\n');
}

export function getCompetencyCatalogSnapshot() {
  return {
    version: DATABASE_VERSION,
    sourceDocument: SOURCE_DOCUMENT_NAME,
    domains: DOMAIN_OVERVIEWS,
    components: COMPONENT_MATRIX,
    aiCodes: ALL_AI_CODES,
    subjects: SUBJECT_OPTIONS,
    gradeDifferentiation: GRADE_DIFFERENTIATION,
  };
}
