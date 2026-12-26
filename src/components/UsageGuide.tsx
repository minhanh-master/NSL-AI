export function UsageGuide() {
  return (
    <section aria-labelledby="guide-heading" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-medium text-emerald-800">Tài liệu hướng dẫn sử dụng</p>
        <h2 id="guide-heading" className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
          Quy trình tích hợp Năng lực số và AI vào giáo án THCS
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Ứng dụng hỗ trợ giáo viên THCS tự động đối chiếu Kế hoạch bài dạy với khung Năng lực số (Công văn 3456/BGDĐT-GDPT) và Khung nội dung giáo dục AI phổ thông, bảo toàn nguyên trạng định dạng gốc.
        </p>
      </div>

      <div className="mt-8 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-lg font-semibold text-emerald-950">
            01. Quy trình 6 bước thực hiện
          </h3>
          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700 list-decimal list-inside">
            <li>
              <strong className="font-semibold text-slate-900">Chọn môn học:</strong> Lựa chọn 1 trong 14 môn học/hoạt động giáo dục cấp THCS. Đối với môn Khoa học tự nhiên hoặc Lịch sử và Địa lí, chọn thêm phân môn tương ứng để tối ưu chiến lược tích hợp.
            </li>
            <li>
              <strong className="font-semibold text-slate-900">Chọn khối lớp:</strong> Lớp 6–7 tự động đối chiếu chỉ báo mức <span className="font-mono-code font-medium">TC1</span> và mã AI đầu <span className="font-mono-code font-medium">6.*/7.*</span>; Lớp 8–9 đối chiếu mức <span className="font-mono-code font-medium">TC2</span> và mã AI đầu <span className="font-mono-code font-medium">8.*/9.*</span>.
            </li>
            <li>
              <strong className="font-semibold text-slate-900">Tải giáo án:</strong> Chấp nhận tệp <span className="font-mono-code">.docx</span>, <span className="font-mono-code">.doc</span>, <span className="font-mono-code">.pdf</span> dung lượng đến 500 MB. Hệ thống tự động chia phần khi tải tệp lớn và kiểm tra chữ ký định dạng thực tế.
            </li>
            <li>
              <strong className="font-semibold text-slate-900">Phân tích và tích hợp:</strong> Nhấn nút <em>PHÂN TÍCH VÀ TÍCH HỢP</em>. Nếu phát hiện môn học hoặc khối lớp trong giáo án khác với lựa chọn ban đầu, hệ thống sẽ tạm dừng để giáo viên xác nhận.
            </li>
            <li>
              <strong className="font-semibold text-slate-900">Kiểm tra và chỉnh sửa:</strong> Xem trước toàn bộ giáo án với nội dung mới hiển thị bằng chữ <em className="text-[#008000]">in nghiêng màu xanh lá (#008000)</em>. Có thể sửa trực tiếp hoặc bỏ đề xuất chưa phù hợp, sau đó nhấn <em>KIỂM TRA VÀ TỰ ĐỘNG SỬA LỖI</em>.
            </li>
            <li>
              <strong className="font-semibold text-slate-900">Tải về sử dụng:</strong> Tải tệp Word (<span className="font-mono-code">[Tên_gốc]_Tich_hop_NLS_AI.docx</span>) hoặc PDF tương ứng khi tất cả 6 tầng kiểm tra đã đạt.
            </li>
          </ol>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-lg font-semibold text-emerald-950">
            02. Quy chuẩn bảo toàn giáo án gốc và định dạng
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700 list-disc list-inside">
            <li>
              Đối với tệp <span className="font-mono-code">.docx</span>, hệ thống thao tác trực tiếp trên cấu trúc Office Open XML của bản sao tài liệu gốc, không viết lại bài học bằng AI.
            </li>
            <li>
              Toàn bộ nội dung gốc, bảng biểu, ô gộp, hình ảnh, công thức Toán/Vật lí/Hóa học (OMML, OLE), header, footer, hyperlink và số trang được bảo toàn nguyên trạng.
            </li>
            <li>
              Mọi đoạn tích hợp mới được gắn kiểu riêng <span className="font-mono-code font-medium text-emerald-900">NLS_AI_Integration</span> với font Times New Roman, cỡ 12pt, in nghiêng, màu xanh lá <span className="font-mono-code">#008000</span> trong cả tệp Word và PDF.
            </li>
            <li>
              Nếu giáo án đã từng được tích hợp mã NLS/AI trước đó, hệ thống tự động nhận diện để tránh chèn trùng lặp.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-lg font-semibold text-emerald-950">
            03. Quyền riêng tư và an toàn dữ liệu
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700 list-disc list-inside">
            <li>Mỗi phiên làm việc được cô lập bằng mã phiên riêng trên trình duyệt và máy chủ.</li>
            <li>Hệ thống từ chối tệp có chứa macro VBA và không thực thi bất kỳ chỉ dẫn ẩn nào trong tài liệu.</li>
            <li>Giáo án và tệp kết quả tự động được xóa khỏi bộ nhớ tạm sau 2 giờ, hoặc xóa ngay lập tức khi giáo viên nhấn nút <em>Xóa giáo án khỏi hệ thống</em>.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
