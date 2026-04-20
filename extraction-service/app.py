"""
Pitch Deck Extraction Service
Extracts text and metadata from PPTX files using python-pptx + Tesseract OCR
"""
import os
import io
import re
import tempfile
import logging
from flask import Flask, request, jsonify
from pptx import Presentation
from pptx.util import Pt
from pptx.enum.shapes import MSO_SHAPE_TYPE
from PIL import Image
import pytesseract

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

# Slide type keywords for classification
SLIDE_TYPE_PATTERNS = {
    'Title': ['title', 'welcome', 'introduction', 'overview', 'about us'],
    'Problem': ['problem', 'challenge', 'pain point', 'issue', 'need', 'gap', 'obstacle'],
    'Solution': ['solution', 'product', 'platform', 'service', 'approach', 'how it works', 'what we do'],
    'Market': ['market', 'tam', 'sam', 'som', 'opportunity', 'industry', 'addressable', 'size'],
    'Business Model': ['business model', 'revenue', 'monetize', 'pricing', 'how we make money', 'streams'],
    'Competition': ['competition', 'competitive', 'competitors', 'landscape', 'vs ', 'versus', 'differentiator'],
    'Team': ['team', 'founder', 'co-founder', 'ceo', 'cto', 'leadership', 'management', 'advisor'],
    'Traction': ['traction', 'milestone', 'growth', 'metric', 'kpi', 'users', 'revenue', 'arr', 'mrr', 'customers'],
    'Financials': ['financial', 'projection', 'forecast', 'p&l', 'revenue model', 'burn rate', 'runway', 'budget'],
    'Ask': ['ask', 'raise', 'funding', 'investment', 'use of funds', 'round', 'series'],
    'Roadmap': ['roadmap', 'timeline', 'plan', 'next steps', 'future'],
    'Summary': ['summary', 'conclusion', 'why invest', 'thesis', 'vision'],
}


def classify_slide(text: str, title: str = '') -> str:
    """Classify a slide based on its text content."""
    combined = (title + ' ' + text).lower()
    scores = {}
    for slide_type, keywords in SLIDE_TYPE_PATTERNS.items():
        score = sum(1 for kw in keywords if kw in combined)
        if score > 0:
            scores[slide_type] = score
    if scores:
        return max(scores, key=scores.get)
    return 'Other'


def extract_text_from_shape(shape) -> str:
    """Extract text from a shape, including tables."""
    texts = []
    try:
        if shape.has_text_frame:
            for para in shape.text_frame.paragraphs:
                line = ' '.join(run.text for run in para.runs if run.text.strip())
                if line.strip():
                    texts.append(line.strip())
        elif shape.shape_type == MSO_SHAPE_TYPE.TABLE:
            table = shape.table
            for row in table.rows:
                row_texts = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_texts:
                    texts.append(' | '.join(row_texts))
    except Exception as e:
        logger.warning(f"Error extracting text from shape: {e}")
    return '\n'.join(texts)


def ocr_image(image_bytes: bytes) -> str:
    """Run Tesseract OCR on image bytes."""
    try:
        img = Image.open(io.BytesIO(image_bytes))
        # Convert to RGB if needed
        if img.mode not in ('RGB', 'L'):
            img = img.convert('RGB')
        text = pytesseract.image_to_string(img, config='--psm 6')
        return text.strip()
    except Exception as e:
        logger.warning(f"OCR failed: {e}")
        return ''


def extract_slide_data(prs: Presentation) -> list:
    """Extract text and metadata from all slides."""
    slides_data = []
    
    for i, slide in enumerate(prs.slides, 1):
        slide_texts = []
        slide_title = ''
        has_text = False
        
        for shape in slide.shapes:
            # Extract title
            if shape.has_text_frame and shape.shape_type == MSO_SHAPE_TYPE.AUTO_SHAPE:
                pass
            
            # Check for title placeholder
            try:
                if hasattr(shape, 'placeholder_format') and shape.placeholder_format:
                    ph_type = shape.placeholder_format.idx
                    if ph_type == 0:  # Title placeholder
                        slide_title = shape.text_frame.text.strip() if shape.has_text_frame else ''
            except Exception:
                pass
            
            # Extract text from all shapes
            text = extract_text_from_shape(shape)
            if text:
                slide_texts.append(text)
                has_text = True
            
            # OCR image shapes
            if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                try:
                    image_bytes = shape.image.blob
                    ocr_text = ocr_image(image_bytes)
                    if ocr_text:
                        slide_texts.append(f"[OCR] {ocr_text}")
                        has_text = True
                except Exception as e:
                    logger.warning(f"Image extraction failed on slide {i}: {e}")
        
        full_text = '\n'.join(slide_texts).strip()
        slide_type = classify_slide(full_text, slide_title)
        
        slides_data.append({
            'slideNumber': i,
            'title': slide_title,
            'text': full_text,
            'type': slide_type,
            'hasText': has_text,
            'characterCount': len(full_text),
        })
    
    return slides_data


def validate_presentation(prs: Presentation) -> None:
    """Validate presentation constraints."""
    slide_count = len(prs.slides)
    
    if slide_count < 5:
        raise ValueError(f"Presentation has only {slide_count} slides. Minimum required: 5")
    
    if slide_count > 20:
        raise ValueError(f"Presentation has {slide_count} slides. Maximum allowed: 20")
    
    # Check for embedded videos (check for media shapes)
    for i, slide in enumerate(prs.slides, 1):
        for shape in slide.shapes:
            try:
                if hasattr(shape, 'media') or shape.shape_type == 16:  # MSO_SHAPE_TYPE.MEDIA
                    raise ValueError(f"Slide {i} contains embedded video/media, which is not supported")
            except AttributeError:
                pass


@app.route('/extract', methods=['POST'])
def extract():
    """Extract text and metadata from uploaded PPTX file."""
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided', 'code': 'NO_FILE'}), 400
    
    file = request.files['file']
    filename = file.filename or 'upload.pptx'
    
    if not filename.lower().endswith(('.ppt', '.pptx')):
        return jsonify({'error': 'Only .ppt and .pptx files are accepted', 'code': 'INVALID_FILE_TYPE'}), 400
    
    try:
        file_bytes = file.read()
        
        # Check for password protection (basic check)
        if file_bytes[:8] == b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1':
            # OLE format — could be encrypted .ppt
            # Try to detect encryption marker
            if b'EncryptedPackage' in file_bytes[:2048]:
                return jsonify({'error': 'Password-protected files are not accepted', 'code': 'ENCRYPTED_FILE'}), 400
        
        # Parse presentation
        prs = Presentation(io.BytesIO(file_bytes))
        
        # Validate
        validate_presentation(prs)
        
        # Extract slides
        slides = extract_slide_data(prs)
        slide_count = len(slides)
        
        # Count recognized types
        recognized_types = set(s['type'] for s in slides if s['type'] not in ('Other', 'Title'))
        
        logger.info(f"Extracted {slide_count} slides from {filename}, types: {recognized_types}")
        
        return jsonify({
            'slides': slides,
            'slideCount': slide_count,
            'recognizedTypes': list(recognized_types),
            'filename': filename,
        })
    
    except ValueError as e:
        return jsonify({'error': str(e), 'code': 'VALIDATION_ERROR'}), 422
    except Exception as e:
        logger.error(f"Extraction failed: {e}", exc_info=True)
        return jsonify({'error': f'Extraction failed: {str(e)}', 'code': 'EXTRACTION_ERROR'}), 500


@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok'})


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000, debug=False)
