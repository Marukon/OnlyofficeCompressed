export const DocumentType = {
  Word: 'word',
  Cell: 'cell',
  Slide: 'slide',
  Pdf: 'pdf',
};

export const docTypeMap = {
  docx: 'word', doc: 'word', odt: 'word', rtf: 'word', txt: 'word', html: 'word',
  mht: 'word', epub: 'word', fb2: 'word', mobi: 'word', docm: 'word', dotx: 'word',
  dotm: 'word', oform: 'word', docxf: 'word',
  pptx: 'slide', ppt: 'slide', odp: 'slide', ppsx: 'slide', pptm: 'slide',
  ppsm: 'slide', potx: 'slide', potm: 'slide', otp: 'slide', odg: 'slide',
  xlsx: 'cell', xls: 'cell', ods: 'cell', csv: 'cell', xlsm: 'cell',
  xltx: 'cell', xltm: 'cell', xlsb: 'cell', ots: 'cell',
  pdf: 'pdf',
};

export function getFileExt(name) {
  if (!name) return '';
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

export function getDocumentType(ext) {
  const cleanExt = (ext || '').toLowerCase().replace(/^\./, '');
  return docTypeMap[cleanExt] || 'word';
}
