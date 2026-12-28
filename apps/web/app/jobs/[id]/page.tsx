import React from 'react';
import { useRouter } from 'next/router';
import { mockJobs } from '../../lib/mock';

const JobDetailPage = () => {
  const router = useRouter();
  const { id } = router.query;
  const job = mockJobs.find(j => j.id === id);

  if (!job) {
    return <div>Job not found</div>;
  }

  return (
    <div>
      <h1>{job.title}</h1>
      <p>Budget: {job.budget}</p>
    </div>
  );
};

export default JobDetailPage;