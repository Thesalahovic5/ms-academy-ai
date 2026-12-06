/* صور الموظفين: صور حقيقية مرخّصة من Pexels (ترخيص بيسمح بالاستخدام التجاري
   من غير إسناد)، مش وجوه مولّدة. رقم الموظف بيفضل ظاهر على الصورة. */

import React from 'react';
import { Employee } from './employees';
import directorPhoto from './photos/emp-director.jpg';
import grammarPhoto from './photos/emp-grammar.jpg';
import vocabPhoto from './photos/emp-vocab.jpg';
import examsPhoto from './photos/emp-exams.jpg';
import notesPhoto from './photos/emp-notes.jpg';
import videoPhoto from './photos/emp-video.jpg';
import studentsPhoto from './photos/emp-students.jpg';
import resultsPhoto from './photos/emp-results.jpg';
import marketingPhoto from './photos/emp-marketing.jpg';
import researchPhoto from './photos/emp-research.jpg';
import moneyPhoto from './photos/emp-money.jpg';
import schedulePhoto from './photos/emp-schedule.jpg';

export const EMP_PHOTO: Record<string, string> = {
    director: directorPhoto,
    grammar: grammarPhoto,
    vocab: vocabPhoto,
    exams: examsPhoto,
    notes: notesPhoto,
    video: videoPhoto,
    students: studentsPhoto,
    results: resultsPhoto,
    marketing: marketingPhoto,
    research: researchPhoto,
    money: moneyPhoto,
    schedule: schedulePhoto,
};

export function Avatar({ employee, waiting, large }: { employee: Employee; waiting?: boolean; large?: boolean }) {
    const photo = EMP_PHOTO[employee.id];
    return (
        <span className={`ms-avatar${large ? ' ms-avatar-lg' : ''}${waiting ? ' is-waiting' : ''}`}>
            {photo ? <img className="ms-avatar-img" src={photo} alt={employee.name} loading="lazy" /> : null}
            <span className="ms-avatar-num">{employee.number}</span>
            <span className="ms-dot" />
        </span>
    );
}
