import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

export interface SampleDescriptor {
  id: string;
  fileName: string;
  title: string;
  subjectId: string;
  subSubjectId?: string;
  grade: 6 | 7 | 8 | 9;
}

export const SAMPLE_LESSON_PLANS: SampleDescriptor[] = [
  {
    id: 'khtn_8',
    fileName: 'Giao_an_KHTN_8_Khoi_luong_rieng.docx',
    title: 'KHTN 8 (Vật lí) – Khối lượng riêng',
    subjectId: 'khtn',
    subSubjectId: 'vat_li',
    grade: 8,
  },
  {
    id: 'toan_7',
    fileName: 'Giao_an_Toan_7_Bieu_do_hinh_quat_tron.docx',
    title: 'Toán 7 – Biểu đồ hình quạt tròn',
    subjectId: 'toan',
    grade: 7,
  },
  {
    id: 'tieng_anh_6',
    fileName: 'Giao_an_Tieng_Anh_6_Unit_3_My_Friends.docx',
    title: 'Tiếng Anh 6 – Unit 3: My Friends',
    subjectId: 'tieng_anh',
    grade: 6,
  },
];

function p(text: string, opts?: { bold?: boolean; heading?: boolean }): Paragraph {
  return new Paragraph({
    heading: opts?.heading ? HeadingLevel.HEADING_2 : undefined,
    spacing: { before: 80, after: 80 },
    children: [
      new TextRun({
        text,
        font: 'Times New Roman',
        size: 24,
        bold: opts?.bold ?? opts?.heading,
      }),
    ],
  });
}

function twoColTable(rows: Array<[string, string]>): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map(
      ([left, right], idx) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 55, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
              },
              children: [p(left, { bold: idx === 0 })],
            }),
            new TableCell({
              width: { size: 45, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
              },
              children: [p(right, { bold: idx === 0 })],
            }),
          ],
        }),
    ),
  });
}

export async function generateSampleDocxBuffer(sampleId: string): Promise<{ fileName: string; buffer: Buffer }> {
  if (sampleId === 'toan_7') {
    const doc = new Document({
      sections: [
        {
          children: [
            p('KẾ HOẠCH BÀI DẠY MÔN TOÁN LỚP 7', { heading: true }),
            p('Bài 1: Thu thập, phân loại và biểu diễn dữ liệu bằng biểu đồ hình quạt tròn (Tiết 1-2)', { bold: true }),
            p('I. MỤC TIÊU', { heading: true }),
            p('1. Về kiến thức: Đọc và mô tả được các dữ liệu ở dạng biểu đồ hình quạt tròn; tính được tỉ số phần trăm của các thành phần.'),
            p('2. Về năng lực: Năng lực tư duy và lập luận toán học, năng lực giải quyết vấn đề toán học, năng lực sử dụng công cụ học toán.'),
            p('3. Về phẩm chất: Chăm chỉ, trung thực trong xử lý số liệu.'),
            p('II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU', { heading: true }),
            p('SGK Toán 7, bảng số liệu mẫu về tỉ lệ các loại rác thải sinh hoạt, thước đo độ, máy tính bỏ túi.'),
            p('III. TIẾN TRÌNH DẠY HỌC', { heading: true }),
            p('Hoạt động 1: Khởi động (5 phút)', { bold: true }),
            p('a) Mục tiêu: Tạo hứng thú và kết nối kiến thức thực tế về biểu diễn tỉ lệ phần trăm.'),
            p('b) Nội dung: Học sinh quan sát bảng số liệu thống kê phương tiện đến trường của học sinh khối 7.'),
            p('c) Sản phẩm: Câu trả lời nhận xét tỉ lệ các nhóm phương tiện.'),
            p('d) Tổ chức thực hiện: GV trình chiếu số liệu, HS thảo luận cặp đôi trong 3 phút và trả lời.'),
            p('Hoạt động 2: Hình thành kiến thức mới (18 phút)', { bold: true }),
            p('a) Mục tiêu: Đọc, phân tích biểu đồ hình quạt tròn và tính góc ở tâm tương ứng với tỉ lệ phần trăm (α = 360° × p%).'),
            p('b) Nội dung: HS đọc biểu đồ cơ cấu sử dụng nước sạch và hoàn thành phiếu học tập.'),
            twoColTable([
              ['Hoạt động của Giáo viên và Học sinh', 'Sản phẩm dự kiến'],
              [
                'GV giao phiếu học tập gồm bảng số liệu 4 nhóm đối tượng. HS tính tỉ lệ % và đối chiếu các hình quạt trên biểu đồ.',
                'Công thức: Số đo cung = 360° × tỉ lệ %. Tổng các tỉ lệ bằng 100%.',
              ],
            ]),
            p('Hoạt động 3: Luyện tập (12 phút)', { bold: true }),
            p('a) Mục tiêu: Củng cố kỹ năng đọc và kiểm tra tính hợp lý của số liệu trên biểu đồ hình quạt tròn.'),
            p('b) Nội dung: HS làm bài tập tính toán số lượng học sinh từ biểu đồ phần trăm cho trước.'),
            p('c) Sản phẩm: Bài giải hoàn chỉnh của các nhóm trên bảng phụ.'),
            p('d) Tổ chức thực hiện: Các nhóm hoàn thành trong 7 phút, đổi chéo chấm bài.'),
            p('Hoạt động 4: Vận dụng (10 phút)', { bold: true }),
            p('a) Mục tiêu: Vận dụng kiến thức biểu đồ hình quạt tròn vào thống kê thực tiễn tại lớp học.'),
            p('b) Nội dung: Khảo sát nhanh môn thể thao yêu thích của tổ, lập bảng số liệu và vẽ biểu đồ hình quạt tròn.'),
            p('c) Sản phẩm: Bảng số liệu và biểu đồ minh họa của từng tổ.'),
            p('d) Tổ chức thực hiện: HS thực hiện theo nhóm 4 người, báo cáo sản phẩm ở tiết sau.'),
          ],
        },
      ],
    });
    return {
      fileName: 'Giao_an_Toan_7_Bieu_do_hinh_quat_tron.docx',
      buffer: await Packer.toBuffer(doc),
    };
  }

  if (sampleId === 'tieng_anh_6') {
    const doc = new Document({
      sections: [
        {
          children: [
            p('KẾ HOẠCH BÀI DẠY MÔN TIẾNG ANH LỚP 6', { heading: true }),
            p('Unit 3: My Friends – Lesson 1: Getting Started (Tiết 1)', { bold: true }),
            p('I. MỤC TIÊU', { heading: true }),
            p('1. Về kiến thức: Từ vựng về bộ phận cơ thể và tính cách bạn bè (friendly, confident, creative, kind).'),
            p('2. Về năng lực: Năng lực giao tiếp tiếng Anh, năng lực hợp tác cặp đôi và nhóm.'),
            p('3. Về phẩm chất: Nhân ái, tôn trọng bạn bè.'),
            p('II. TIẾN TRÌNH DẠY HỌC', { heading: true }),
            p('Hoạt động 1: Khởi động (Warm-up - 5 phút)', { bold: true }),
            p('a) Mục tiêu: Kích hoạt vốn từ vựng miêu tả ngoại hình và tính cách.'),
            p('b) Nội dung: HS xem tranh và đoán tính cách nhân vật.'),
            p('c) Sản phẩm: Danh sách các tính từ miêu tả bạn bè.'),
            p('d) Tổ chức thực hiện: GV tổ chức trò chơi đoán từ nhanh theo 2 đội.'),
            p('Hoạt động 2: Hình thành kiến thức mới (15 phút)', { bold: true }),
            p('a) Mục tiêu: Nghe đọc hội thoại và phát âm đúng các tính từ miêu tả tính cách.'),
            p('b) Nội dung: HS nghe đoạn hội thoại giữa Mai, Phong và Châu, luyện đọc theo cặp và tra nghĩa từ mới.'),
            p('c) Sản phẩm: Bảng ghi chú từ vựng và phát âm chuẩn của HS.'),
            p('d) Tổ chức thực hiện: GV mở file nghe, HS thực hành đọc cặp đôi.'),
            p('Hoạt động 3: Vận dụng (10 phút)', { bold: true }),
            p('a) Mục tiêu: Viết đoạn văn ngắn 4–5 câu giới thiệu người bạn thân.'),
            p('b) Nội dung: HS viết đoạn giới thiệu về tính cách, sở thích của bạn mình và đọc trước lớp.'),
            p('c) Sản phẩm: Đoạn văn ngắn bằng tiếng Anh trong vở bài tập.'),
            p('d) Tổ chức thực hiện: HS làm việc cá nhân, chia sẻ theo cặp và GV nhận xét.'),
          ],
        },
      ],
    });
    return {
      fileName: 'Giao_an_Tieng_Anh_6_Unit_3_My_Friends.docx',
      buffer: await Packer.toBuffer(doc),
    };
  }

  // Default: khtn_8
  const doc = new Document({
    sections: [
      {
        children: [
          p('KẾ HOẠCH BÀI DẠY MÔN KHOA HỌC TỰ NHIÊN LỚP 8 (PHÂN MÔN VẬT LÍ)', { heading: true }),
          p('Bài 13: Khối lượng riêng (Tiết 1 - Thời lượng: 45 phút)', { bold: true }),
          p('I. MỤC TIÊU', { heading: true }),
          p('1. Về kiến thức: Nêu được định nghĩa khối lượng riêng (D = m / V), đơn vị đo kg/m³ hoặc g/cm³; giải thích được cách xác định khối lượng riêng của vật rắn.'),
          p('2. Về năng lực: Năng lực khoa học tự nhiên (nhận thức khoa học tự nhiên, tìm hiểu tự nhiên thông qua thí nghiệm đo m và V), năng lực tự chủ và giao tiếp.'),
          p('3. Về phẩm chất: Trung thực, cẩn trọng trong đo đạc số liệu thực nghiệm.'),
          p('II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU', { heading: true }),
          p('Cân điện tử, bình chia độ, các khối kim loại (nhôm, sắt, đồng), thước đo, phiếu học tập.'),
          p('III. TIẾN TRÌNH DẠY HỌC', { heading: true }),
          p('Hoạt động 1: Khởi động (5 phút)', { bold: true }),
          p('a) Mục tiêu: Tạo tình huống có vấn đề về sự khác nhau giữa khối lượng của các vật có cùng thể tích.'),
          p('b) Nội dung: GV đưa hai khối lập phương bằng sắt và gỗ có cùng kích thước, yêu cầu HS dự đoán khối nào nặng hơn và giải thích.'),
          p('c) Sản phẩm: Câu trả lời dự đoán ban đầu của HS.'),
          p('d) Tổ chức thực hiện: GV nêu vấn đề, HS thảo luận nhanh và trả lời.'),
          p('Hoạt động 2: Hình thành kiến thức mới – Khái niệm khối lượng riêng (18 phút)', { bold: true }),
          p('a) Mục tiêu: HS thực hiện thí nghiệm đo khối lượng m và thể tích V để rút ra tỉ số D = m / V không đổi với cùng một chất.'),
          p('b) Nội dung: Các nhóm đo 3 thỏi kim loại cùng chất có thể tích khác nhau, ghi bảng số liệu thực nghiệm và tính tỉ số m/V.'),
          twoColTable([
            ['Hoạt động của Giáo viên và Học sinh', 'Sản phẩm dự kiến'],
            [
              'GV hướng dẫn cách sử dụng cân điện tử và bình chia độ. HS thực hiện đo m (g) và V (cm³) của 3 mẫu vật, ghi vào bảng thực nghiệm và tính D = m / V.',
              'Bảng số liệu đo m, V và nhận xét: Tỉ số m/V là hằng số đặc trưng cho mỗi chất, gọi là khối lượng riêng (D = m/V).',
            ],
          ]),
          p('Hoạt động 3: Luyện tập (12 phút)', { bold: true }),
          p('a) Mục tiêu: Vận dụng công thức D = m / V để tính khối lượng riêng và tra cứu bảng khối lượng riêng một số chất.'),
          p('b) Nội dung: HS giải bài tập xác định tên kim loại dựa trên giá trị khối lượng riêng đo được.'),
          p('c) Sản phẩm: Bài giải hoàn chỉnh của các nhóm.'),
          p('d) Tổ chức thực hiện: HS làm việc theo nhóm 4 người, đối chiếu kết quả giữa các nhóm.'),
          p('Hoạt động 4: Vận dụng (10 phút)', { bold: true }),
          p('a) Mục tiêu: Đề xuất phương án xác định khối lượng riêng của một vật có hình dạng bất kỳ trong đời sống.'),
          p('b) Nội dung: HS thiết kế quy trình đo khối lượng riêng của hòn sỏi bằng cân và bình chia độ.'),
          p('c) Sản phẩm: Bản mô tả quy trình đo và dự kiến sai số.'),
          p('d) Tổ chức thực hiện: Các nhóm trình bày ngắn gọn phương án, GV nhận xét và tổng kết bài học.'),
        ],
      },
    ],
  });
  return {
    fileName: 'Giao_an_KHTN_8_Khoi_luong_rieng.docx',
    buffer: await Packer.toBuffer(doc),
  };
}
