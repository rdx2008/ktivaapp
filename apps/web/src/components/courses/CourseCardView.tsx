import Link from 'next/link';
import type { CourseCard } from '@plataforma/shared';
import { CourseCover } from '../CourseCover';
import { ProgressBar } from './ProgressBar';

export function CourseCardView({ course }: { course: CourseCard }) {
  return (
    <Link href={`/cursos/${course.id}`} className="course-card">
      <CourseCover title={course.title} coverUrl={course.coverUrl} locked={!course.hasAccess} />
      <div className="course-card-body">
        <strong>{course.title}</strong>
        <span className="muted small">
          {course.lessonCount} {course.lessonCount === 1 ? 'aula' : 'aulas'}
          {!course.hasAccess && ' · Bloqueado'}
        </span>
        {course.progress && <ProgressBar value={course.progress.percent} label />}
      </div>
    </Link>
  );
}
