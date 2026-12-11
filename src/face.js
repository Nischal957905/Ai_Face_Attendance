import * as faceapi from "@vladmandic/face-api";

const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
const MATCH_THRESHOLD = 0.55;

let modelsReady = false;

export async function loadFaceModels() {
  if (modelsReady) return;
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ]);
  modelsReady = true;
}

function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read captured image."));
    };
    img.src = url;
  });
}

async function detectDescriptor(blob) {
  await loadFaceModels();
  const img = await blobToImage(blob);
  const detection = await faceapi
    .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) {
    throw new Error("No face detected. Face the camera with clear lighting and try again.");
  }
  return detection.descriptor;
}

export async function enrollFromBlob(blob) {
  return detectDescriptor(blob);
}

export async function recognizeFromBlob(blob, students) {
  const probe = await detectDescriptor(blob);
  const labeled = students
    .filter((s) => s.descriptors?.length)
    .map(
      (s) =>
        new faceapi.LabeledFaceDescriptors(
          s.id,
          s.descriptors.map((d) => new Float32Array(d))
        )
    );

  if (!labeled.length) {
    return {
      recognized: false,
      message: "No enrolled faces yet. Add a student and capture samples first.",
    };
  }

  const matcher = new faceapi.FaceMatcher(labeled, MATCH_THRESHOLD);
  const best = matcher.findBestMatch(probe);

  if (best.label === "unknown") {
    return {
      recognized: false,
      confidence: Math.max(0, (1 - best.distance) * 100),
      message: "Face detected but not matched to an enrolled student.",
    };
  }

  const student = students.find((s) => s.id === best.label);
  return {
    recognized: true,
    student,
    confidence: Math.max(0, (1 - best.distance) * 100),
    message: "Match found.",
  };
}
