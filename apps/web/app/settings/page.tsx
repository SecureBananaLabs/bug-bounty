import React from 'react';
import { Card, Button } from '@packages/ui';
import { mockData } from '@apps/web/lib/mock';

const SettingsPage = () => {
  return (
    <div>
      <h1>Settings</h1>
      <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
        {mockData.settingsSections.map((section) => (
          <Card key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.description}</p>
            <div className='mt-4'>
              {section.statuses.map((status) => (
                <span key={status} className='bg-green-100 text-green-800 text-sm font-medium mr-2 px-2.5 py-0.5 rounded dark:bg-green-200 dark:text-green-900'>
                  {status}
                </span>
              ))}
            </div>
            <Button className='mt-4'>Manage</Button>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default SettingsPage;