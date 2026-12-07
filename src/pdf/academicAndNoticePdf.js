import React from 'react';
import { openPdfDocumentInTab } from './pdfEngine';

export const openTimetablePdfInTab = async (props = {}) => {
  const { default: TimetableDocument } = await import('./documents/TimetableDocument');
  const safeTitle = String(props.title || 'Timetable').replace(/[^a-zA-Z0-9_-]/g, '_');
  return await openPdfDocumentInTab(() => React.createElement(TimetableDocument, props), {
    title: props.title || 'Weekly Timetable PDF',
    subtitle: 'Generating A4 landscape timetable PDF in your browser...',
    fallbackFileName: `${safeTitle}.pdf`,
  });
};

export const openExamSchedulePdfInTab = async (props = {}) => {
  const { default: ExamScheduleDocument } = await import('./documents/ExamScheduleDocument');
  const safeName = String(props.examName || 'Exam_Schedule').replace(/[^a-zA-Z0-9_-]/g, '_');
  return await openPdfDocumentInTab(() => React.createElement(ExamScheduleDocument, props), {
    title: `Exam Schedule - ${props.examName || ''}`,
    subtitle: 'Generating official exam date sheet PDF in your browser...',
    fallbackFileName: `Exam_Schedule_${safeName}.pdf`,
  });
};

export const openNoticeCircularPdfInTab = async (props = {}) => {
  const { default: NoticeCircularDocument } = await import('./documents/NoticeCircularDocument');
  const safeTitle = String(props.notice?.title || 'Notice').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  return await openPdfDocumentInTab(() => React.createElement(NoticeCircularDocument, props), {
    title: `Notice - ${props.notice?.title || 'Circular'}`,
    subtitle: 'Generating official letterhead notice PDF in your browser...',
    fallbackFileName: `Notice_${safeTitle}.pdf`,
  });
};
