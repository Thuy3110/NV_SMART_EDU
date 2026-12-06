
import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { UpdateCourseDto } from './dto/update-course.dto';

@Injectable()
export class CoursesService {
    constructor(
        private readonly prisma: PrismaService,
    ) { }

    // GET /courses
    // GET /courses?majorId=7
    // GET /courses?majorId=7&cohortYear=2025
    async findAll(
        majorId?: number,
        cohortYear?: number,
    ) {
        return this.prisma.course.findMany({
            where: {
                ...(majorId !== undefined && {
                    majorId,
                }),
                ...(cohortYear !== undefined && {
                    cohortLinks: {
                        some: {
                            cohort: {
                                year: cohortYear,
                            },
                        },
                    },
                }),
            },
            include: {
                major: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    },
                },
            },
            orderBy: {
                id: 'asc',
            },
        });
    }

    // Lấy danh sách khóa của ngành (tổng hợp từ CourseCohort, MajorYear và Student để ngành nào cũng có đủ khóa)
    async findCohorts(majorId: number) {
        const major = await this.prisma.major.findUnique({
            where: { id: majorId },
            select: { id: true },
        });

        if (!major) {
            throw new NotFoundException(
                `Không tìm thấy ngành có ID ${majorId}`,
            );
        }

        const [courseCohorts, majorYears, studentCohorts] = await Promise.all([
            this.prisma.cohort.findMany({
                where: {
                    courseLinks: {
                        some: {
                            course: {
                                majorId,
                            },
                        },
                    },
                },
                select: {
                    id: true,
                    year: true,
                },
            }),
            this.prisma.majorYear.findMany({
                where: { majorId },
                select: {
                    academicYear: {
                        select: { year: true },
                    },
                },
            }),
            this.prisma.student.findMany({
                where: { majorId },
                distinct: ['cohortYear'],
                select: { cohortYear: true },
            }),
        ]);

        const cohortMap = new Map<number, { id: number; year: number }>();
        for (const c of courseCohorts) {
            cohortMap.set(c.year, { id: c.id, year: c.year });
        }
        for (const my of majorYears) {
            const y = my.academicYear.year;
            if (!cohortMap.has(y)) {
                cohortMap.set(y, { id: y, year: y });
            }
        }
        for (const st of studentCohorts) {
            const y = st.cohortYear;
            if (!cohortMap.has(y)) {
                cohortMap.set(y, { id: y, year: y });
            }
        }

        // Nếu ngành mới tạo chưa gắn năm nào, trả về các khóa mặc định gần nhất
        if (cohortMap.size === 0) {
            const currentYear = new Date().getFullYear();
            for (let y = currentYear; y >= 2022; y--) {
                cohortMap.set(y, { id: y, year: y });
            }
        }

        return Array.from(cohortMap.values()).sort((a, b) => b.year - a.year);
    }

    // GET /courses/:id
    async findOne(id: number) {
        const course = await this.prisma.course.findUnique({
            where: { id },
            include: {
                major: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    },
                },
            },
        });

        if (!course) {
            throw new NotFoundException(
                `Không tìm thấy học phần có ID ${id}`,
            );
        }

        return course;
    }

    // PATCH /courses/:id
    // Cập nhật thông tin học phần trong MySQL
    async update(
        id: number,
        dto: UpdateCourseDto,
    ) {
        const course = await this.prisma.course.findUnique({
            where: { id },
        });

        if (!course) {
            throw new NotFoundException(
                `Không tìm thấy học phần có ID ${id}`,
            );
        }

        return this.prisma.course.update({
            where: { id },
            data: {
                ...(dto.code !== undefined && {
                    code: dto.code,
                }),
                ...(dto.name !== undefined && {
                    name: dto.name,
                }),
                ...(dto.credits !== undefined && {
                    credits: dto.credits,
                }),
                ...(dto.semester !== undefined && {
                    semester: dto.semester,
                }),
                ...(dto.moduleCode !== undefined && {
                    moduleCode: dto.moduleCode,
                }),
                ...(dto.replacementCode !== undefined && {
                    replacementCode: dto.replacementCode,
                }),
                ...(dto.replacementName !== undefined && {
                    replacementName: dto.replacementName,
                }),
            },
            include: {
                major: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    },
                },
            },
        });
    }

    async updateSemester(id: number, semester: number) {
        if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
            throw new BadRequestException('Học kỳ phải là số nguyên từ 1 đến 8.');
        }

        const course = await this.prisma.course.findUnique({
            where: { id },
            select: { id: true },
        });
        if (!course) {
            throw new NotFoundException(`Không tìm thấy học phần có ID ${id}`);
        }

        return this.prisma.course.update({
            where: { id },
            data: { semester },
            select: { id: true, semester: true },
        });
    }
}
