// Built-in offline question bank. { t: topic, q, options[4], answer: index, explanation }
window.MCQ_BANK = [
  // Aptitude
  { t: 'Aptitude', q: 'A train 120 m long passes a pole in 6 seconds. What is its speed?', options: ['60 km/h', '72 km/h', '80 km/h', '90 km/h'], answer: 1, explanation: '120/6 = 20 m/s; 20 × 18/5 = 72 km/h.' },
  { t: 'Aptitude', q: 'If 5 workers finish a job in 12 days, how many days will 6 workers take?', options: ['8', '9', '10', '14'], answer: 2, explanation: 'Total work = 60 worker-days; 60/6 = 10 days.' },
  { t: 'Aptitude', q: 'What is 15% of 240?', options: ['32', '36', '38', '40'], answer: 1, explanation: '0.15 × 240 = 36.' },
  { t: 'Aptitude', q: 'The ratio of A to B is 3:5. If B is 40, what is A?', options: ['20', '24', '25', '30'], answer: 1, explanation: 'A = 40 × 3/5 = 24.' },
  { t: 'Aptitude', q: 'Simple interest on ₹5000 at 8% per year for 3 years is:', options: ['₹1000', '₹1200', '₹1400', '₹1500'], answer: 1, explanation: '5000 × 8 × 3 / 100 = 1200.' },
  { t: 'Aptitude', q: 'Find the next number: 2, 6, 12, 20, 30, ?', options: ['40', '42', '44', '36'], answer: 1, explanation: 'Differences are 4, 6, 8, 10, 12 → 30 + 12 = 42.' },
  // DSA
  { t: 'Data Structures & Algorithms', q: 'What is the time complexity of binary search on a sorted array?', options: ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'], answer: 1, explanation: 'Each step halves the search space.' },
  { t: 'Data Structures & Algorithms', q: 'Which data structure follows LIFO order?', options: ['Queue', 'Stack', 'Heap', 'Linked list'], answer: 1, explanation: 'Stack: last in, first out.' },
  { t: 'Data Structures & Algorithms', q: 'Worst-case time complexity of quicksort is:', options: ['O(n log n)', 'O(n)', 'O(n²)', 'O(log n)'], answer: 2, explanation: 'Bad pivots (e.g. sorted input) give n² comparisons.' },
  { t: 'Data Structures & Algorithms', q: 'Which traversal of a BST gives sorted order?', options: ['Preorder', 'Inorder', 'Postorder', 'Level order'], answer: 1, explanation: 'Inorder visits left, root, right.' },
  { t: 'Data Structures & Algorithms', q: 'BFS on a graph typically uses which structure?', options: ['Stack', 'Queue', 'Priority queue', 'Hash map'], answer: 1, explanation: 'BFS explores level by level using a queue.' },
  { t: 'Data Structures & Algorithms', q: 'Average lookup time in a hash table is:', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], answer: 0, explanation: 'Hashing gives constant average-time access.' },
  // DBMS
  { t: 'DBMS & SQL', q: 'Which SQL clause filters groups after GROUP BY?', options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], answer: 1, explanation: 'HAVING filters aggregated groups; WHERE filters rows.' },
  { t: 'DBMS & SQL', q: 'A primary key column can contain:', options: ['Duplicate values', 'NULL values', 'Only unique, non-NULL values', 'Only numbers'], answer: 2, explanation: 'Primary keys are unique and NOT NULL.' },
  { t: 'DBMS & SQL', q: 'Which normal form removes transitive dependencies?', options: ['1NF', '2NF', '3NF', 'BCNF only'], answer: 2, explanation: '3NF removes transitive dependency on the key.' },
  { t: 'DBMS & SQL', q: 'The "A" in ACID stands for:', options: ['Availability', 'Atomicity', 'Accuracy', 'Authorization'], answer: 1, explanation: 'Atomicity: all or nothing.' },
  { t: 'DBMS & SQL', q: 'Which JOIN returns all rows from the left table?', options: ['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'CROSS JOIN'], answer: 1, explanation: 'LEFT JOIN keeps every left row, NULLs where no match.' },
  // OS
  { t: 'Operating Systems', q: 'Which scheduling algorithm can cause starvation?', options: ['Round Robin', 'FCFS', 'Shortest Job First', 'None of these'], answer: 2, explanation: 'Long jobs may wait forever under SJF.' },
  { t: 'Operating Systems', q: 'A deadlock requires all of these EXCEPT:', options: ['Mutual exclusion', 'Hold and wait', 'Preemption', 'Circular wait'], answer: 2, explanation: 'The condition is NO preemption.' },
  { t: 'Operating Systems', q: 'Thrashing happens when:', options: ['CPU is idle', 'Too much paging activity', 'Disk is full', 'Too many threads finish'], answer: 1, explanation: 'System spends more time swapping pages than executing.' },
  { t: 'Operating Systems', q: 'Which is NOT shared between threads of the same process?', options: ['Code', 'Heap', 'Stack', 'Open files'], answer: 2, explanation: 'Each thread has its own stack.' },
  { t: 'Operating Systems', q: 'A semaphore is mainly used for:', options: ['Memory allocation', 'Process synchronization', 'File compression', 'Disk scheduling'], answer: 1, explanation: 'Semaphores control access to shared resources.' },
  // OOP
  { t: 'OOP', q: 'Hiding internal details and exposing only needed parts is:', options: ['Inheritance', 'Encapsulation', 'Polymorphism', 'Overloading'], answer: 1, explanation: 'Encapsulation bundles data and restricts access.' },
  { t: 'OOP', q: 'Method overriding is an example of:', options: ['Compile-time polymorphism', 'Runtime polymorphism', 'Encapsulation', 'Abstraction only'], answer: 1, explanation: 'The method called is decided at runtime.' },
  { t: 'OOP', q: 'An abstract class in Java:', options: ['Cannot have constructors', 'Cannot be instantiated', 'Must have only abstract methods', 'Cannot be extended'], answer: 1, explanation: 'You cannot create objects of an abstract class.' },
  { t: 'OOP', q: 'Which keyword refers to the current object in Java?', options: ['self', 'this', 'super', 'me'], answer: 1, explanation: '"this" points to the current instance.' },
  // Networks
  { t: 'Computer Networks', q: 'Which protocol is connection-oriented?', options: ['UDP', 'TCP', 'IP', 'ICMP'], answer: 1, explanation: 'TCP uses a handshake and guarantees delivery.' },
  { t: 'Computer Networks', q: 'Default port for HTTPS is:', options: ['80', '21', '443', '8080'], answer: 2, explanation: 'HTTPS uses port 443.' },
  { t: 'Computer Networks', q: 'DNS converts:', options: ['IP to MAC', 'Domain name to IP', 'MAC to IP', 'Port to IP'], answer: 1, explanation: 'DNS resolves names like google.com to IPs.' },
  { t: 'Computer Networks', q: 'How many layers does the OSI model have?', options: ['4', '5', '7', '8'], answer: 2, explanation: 'Physical to Application: 7 layers.' },
  // JavaScript
  { t: 'JavaScript', q: 'What does typeof null return?', options: ['"null"', '"object"', '"undefined"', '"number"'], answer: 1, explanation: 'A long-standing JS quirk: typeof null is "object".' },
  { t: 'JavaScript', q: 'Which declaration is block-scoped and cannot be reassigned?', options: ['var', 'let', 'const', 'function'], answer: 2, explanation: 'const is block-scoped and not reassignable.' },
  { t: 'JavaScript', q: 'What is the result of 2 + "2" in JavaScript?', options: ['4', '"22"', 'NaN', 'Error'], answer: 1, explanation: 'Number is coerced to string and concatenated.' },
  { t: 'JavaScript', q: 'Which method creates a new array with elements that pass a test?', options: ['map', 'filter', 'reduce', 'forEach'], answer: 1, explanation: 'filter keeps elements where the callback returns true.' },
  { t: 'JavaScript', q: 'Promise.all rejects when:', options: ['All promises reject', 'Any one promise rejects', 'The first promise resolves', 'Never'], answer: 1, explanation: 'It fails fast on the first rejection.' }
];
