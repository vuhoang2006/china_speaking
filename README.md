# Luyện Nói Tiếng Trung (PWA)

Web app luyện nói tiếng Trung tối giản, phản hồi nhanh, tương thích GitHub Pages và cài đặt dạng PWA.

## Tính năng chính
- **Câu mẫu & Tự nhập**: Chọn nhanh câu mẫu hoặc nhập câu tiếng Trung bất kỳ, tự động sinh Pinyin.
- **Giọng đọc mẫu (TTS)**: Ưu tiên giọng Natural/Neural của trình duyệt, cho phép chọn voice hoặc cắm TTS API ngoài.
- **Mic toggle liên tục**: Bấm 1 lần để nói, bấm lại để dừng; tự nối lại khi Web Speech API tự ngắt và hỗ trợ `MediaRecorder` + STT backend.
- **Phân tích & Chấm điểm**:
  - *Offline*: tính **Khớp âm / thanh điệu** dựa trên thanh mẫu, vận mẫu, thanh điệu Pinyin + chữ Hán (gắn nhãn *Ước lượng cục bộ*).
  - *AI / API*: chấm điểm ngữ pháp thực tế, đánh giá ý nghĩa và gợi ý câu sửa tự nhiên.
- **Lịch sử & Thử lại**: Lưu lịch sử ngắn gọn trong `localStorage`.

## Chạy cục bộ
```bash
npx serve .
# hoặc
python -m http.server 8080
```
Mở trên Chrome hoặc Microsoft Edge để dùng Mic và giọng đọc Natural.
