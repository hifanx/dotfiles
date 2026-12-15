// Text, faces and salient objects in an image, via macOS Vision. Boxes are pixels, top-left origin: [x0, y0, x1, y1].
// usage: swift vision.swift IMAGE  -> JSON {size, text: [{box, text}], faces: [box], salient: [box]}
import Foundation
import ImageIO
import Vision

let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    FileHandle.standardError.write("can't read \(url.path)\n".data(using: .utf8)!)
    exit(1)
}
let w = Double(image.width), h = Double(image.height)
func box(_ r: CGRect) -> [Int] {  // Vision boxes are normalized with a bottom-left origin
    [Int(r.minX * w), Int((1 - r.maxY) * h), Int((r.maxX * w).rounded(.up)), Int(((1 - r.minY) * h).rounded(.up))]
}

let text = VNRecognizeTextRequest()
text.recognitionLevel = .accurate
text.automaticallyDetectsLanguage = true  // posters mix English, Japanese, Chinese…
text.usesLanguageCorrection = false
let faces = VNDetectFaceRectanglesRequest()
let salient = VNGenerateAttentionBasedSaliencyImageRequest()
try VNImageRequestHandler(cgImage: image).perform([text, faces, salient])

let result: [String: Any] = [
    "size": [image.width, image.height],
    "text": (text.results ?? []).map { ["box": box($0.boundingBox), "text": $0.topCandidates(1).first?.string ?? ""] },
    "faces": (faces.results ?? []).map { box($0.boundingBox) },
    "salient": (salient.results?.first?.salientObjects ?? []).map { box($0.boundingBox) },
]
print(String(data: try JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]), encoding: .utf8)!)
